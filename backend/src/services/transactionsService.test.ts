import { prisma } from '../db/client.js';
import { pool } from '../db/pool.js';
import { createUser, findUserByEmail } from '../db/userRepository.js';
import { InvalidCurrencyError, RateServiceError } from './currencyConversionService.js';
import type { FetchRates } from './frankfurterClient.js';
import { getMonthlyTransactions } from './transactionsService.js';

const EMAIL = 'transactions-service@example.com';
// Unusual codes so the tests never touch real cached rates.
const HOME = 'ZWB';
const FOREIGN = 'ZWA';

function tx(userId: string, date: string, amountCents: number, currency: string, counterparty = 'Shop') {
  return { userId, date: new Date(`${date}T00:00:00Z`), amountCents, currency, counterparty, details: 'Test' };
}

function fakeApi(rates: Record<string, number>) {
  const calls: [string, string, string, string][] = [];
  const fetchRates: FetchRates = async (base, quote, from, to) => {
    calls.push([base, quote, from, to]);
    return Object.entries(rates)
      .filter(([date]) => date >= from && date <= to)
      .map(([date, rate]) => ({ date, rate }));
  };
  return { fetchRates, calls };
}

describe('getMonthlyTransactions', () => {
  let userId: string;

  beforeEach(async () => {
    await createUser(EMAIL, 'hashed-password');
    userId = (await findUserByEmail(EMAIL))!.id;
    await prisma.exchangeRate.deleteMany({ where: { base: FOREIGN } });
  });

  afterEach(async () => {
    await prisma.user.deleteMany({ where: { email: EMAIL } });
    await prisma.exchangeRate.deleteMany({ where: { base: FOREIGN } });
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it('keeps each amount and currency and adds the amount converted at the rate of its own day', async () => {
    await prisma.transaction.createMany({
      data: [tx(userId, '2026-08-10', -1000, FOREIGN), tx(userId, '2026-08-20', 500, FOREIGN)],
    });
    const api = fakeApi({ '2026-08-10': 2, '2026-08-20': 3 });

    const result = await getMonthlyTransactions(userId, '2026-08', HOME, api.fetchRates);

    expect(result.currency).toBe(HOME);
    expect(result.ratesAvailable).toBe(true);
    expect(result.ratesApproximate).toBe(false);
    expect(result.transactions.map((t) => [t.date, t.amountCents, t.currency, t.convertedAmountCents])).toEqual([
      ['2026-08-20', 500, FOREIGN, 1500],
      ['2026-08-10', -1000, FOREIGN, -2000],
    ]);
  });

  it('keeps the newest-first order and the category when currencies are mixed', async () => {
    await prisma.transaction.createMany({
      data: [
        tx(userId, '2026-08-01', 300000, HOME, 'Acme'),
        tx(userId, '2026-08-15', -1500, FOREIGN, 'Rewe'),
        tx(userId, '2026-08-31', -100, HOME, 'Bank'),
      ],
    });

    const result = await getMonthlyTransactions(userId, '2026-08', HOME, fakeApi({ '2026-08-15': 2 }).fetchRates);

    expect(result.transactions.map((t) => [t.counterparty, t.category, t.convertedAmountCents])).toEqual([
      ['Bank', 'other', -100],
      ['Rewe', 'groceries', -3000],
      ['Acme', 'income', 300000],
    ]);
  });

  it('uses the most common currency of the month when none is asked for', async () => {
    await prisma.transaction.createMany({
      data: [
        tx(userId, '2026-08-01', -100, FOREIGN),
        tx(userId, '2026-08-02', -100, FOREIGN),
        tx(userId, '2026-08-03', -100, HOME),
      ],
    });
    const api = fakeApi({ '2026-08-03': 1 });

    const result = await getMonthlyTransactions(userId, '2026-08', undefined, api.fetchRates);

    expect(result.currency).toBe(FOREIGN);
    expect(result.transactions.map((t) => t.currency).sort()).toEqual([FOREIGN, FOREIGN, HOME]);
  });

  it('uses the asked-for currency in capital letters', async () => {
    await prisma.transaction.createMany({ data: [tx(userId, '2026-08-01', -100, HOME)] });

    const result = await getMonthlyTransactions(userId, '2026-08', HOME.toLowerCase(), fakeApi({}).fetchRates);

    expect(result.currency).toBe(HOME);
  });

  it('does not call the API when every amount is already in the currency', async () => {
    await prisma.transaction.createMany({ data: [tx(userId, '2026-08-01', -100, HOME)] });
    const api = fakeApi({});

    const result = await getMonthlyTransactions(userId, '2026-08', HOME, api.fetchRates);

    expect(api.calls).toHaveLength(0);
    expect(result.transactions[0]!.convertedAmountCents).toBe(-100);
  });

  it('falls back to EUR for a month without transactions', async () => {
    const result = await getMonthlyTransactions(userId, '2026-08', undefined, fakeApi({}).fetchRates);

    expect(result).toEqual({
      month: '2026-08',
      currency: 'EUR',
      ratesAvailable: true,
      ratesApproximate: false,
      unconvertedCount: 0,
      transactions: [],
    });
  });

  it('marks the result approximate when a day used an older cached rate', async () => {
    await prisma.exchangeRate.create({
      data: { date: new Date('2026-08-01T00:00:00Z'), base: FOREIGN, quote: HOME, rate: 2 },
    });
    await prisma.transaction.createMany({ data: [tx(userId, '2026-08-03', -100, FOREIGN)] });

    const result = await getMonthlyTransactions(userId, '2026-08', HOME, fakeApi({}).fetchRates);

    expect(result.ratesAvailable).toBe(true);
    expect(result.ratesApproximate).toBe(true);
    expect(result.transactions[0]!.convertedAmountCents).toBe(-200);
  });

  it('still returns the whole list, without converted amounts, when the rate service is down', async () => {
    await prisma.transaction.createMany({
      data: [tx(userId, '2026-08-01', -100, FOREIGN), tx(userId, '2026-08-02', -200, HOME)],
    });
    const down: FetchRates = async () => {
      throw new RateServiceError('down');
    };

    const result = await getMonthlyTransactions(userId, '2026-08', HOME, down);

    expect(result.ratesAvailable).toBe(false);
    expect(result.ratesApproximate).toBe(false);
    expect(result.currency).toBe(HOME);
    expect(result.transactions.map((t) => [t.amountCents, t.currency, t.convertedAmountCents])).toEqual([
      [-200, HOME, null],
      [-100, FOREIGN, null],
    ]);
  });

  it('does not hide an unknown currency behind the rate outage handling', async () => {
    await prisma.transaction.createMany({ data: [tx(userId, '2026-08-01', -100, FOREIGN)] });
    const unknown: FetchRates = async () => {
      throw new InvalidCurrencyError('unknown');
    };

    await expect(getMonthlyTransactions(userId, '2026-08', HOME, unknown)).rejects.toThrow(InvalidCurrencyError);
  });

  it('keeps a transaction of an unknown currency in the list, unconverted, and counts it', async () => {
    const UNKNOWN = 'ZWC';
    await prisma.transaction.createMany({
      data: [tx(userId, '2026-08-01', -100, HOME), tx(userId, '2026-08-02', -200, UNKNOWN)],
    });
    const fetchRates: FetchRates = async (base, quote) => {
      if (base === UNKNOWN || quote === UNKNOWN) throw new InvalidCurrencyError(`Unsupported currency: ${base}/${quote}`);
      return [];
    };

    const result = await getMonthlyTransactions(userId, '2026-08', HOME, fetchRates);

    expect(result.ratesAvailable).toBe(true);
    expect(result.unconvertedCount).toBe(1);
    expect(result.transactions.map((t) => [t.amountCents, t.currency, t.convertedAmountCents])).toEqual([
      [-200, UNKNOWN, null],
      [-100, HOME, -100],
    ]);
  });

  it('counts none when the rate service is down, because the outage has its own flag', async () => {
    await prisma.transaction.createMany({
      data: [tx(userId, '2026-08-01', -100, FOREIGN), tx(userId, '2026-08-02', -200, HOME)],
    });
    const down: FetchRates = async () => {
      throw new RateServiceError('down');
    };

    const result = await getMonthlyTransactions(userId, '2026-08', HOME, down);

    expect(result.ratesAvailable).toBe(false);
    expect(result.unconvertedCount).toBe(0);
  });

  it('counts none when every currency can be converted', async () => {
    await prisma.transaction.createMany({ data: [tx(userId, '2026-08-01', -100, HOME)] });

    const result = await getMonthlyTransactions(userId, '2026-08', HOME, fakeApi({}).fetchRates);

    expect(result.unconvertedCount).toBe(0);
  });

  describe('without conversion (convert: false)', () => {
    it('returns the rows with their own amounts and no converted amounts, and asks the rate service for nothing', async () => {
      await prisma.transaction.createMany({
        data: [
          tx(userId, '2026-08-01', -100, FOREIGN, 'REWE Markt'),
          tx(userId, '2026-08-02', -200, HOME, 'Netflix'),
        ],
      });
      const api = fakeApi({ '2026-08-01': 2 });

      const result = await getMonthlyTransactions(userId, '2026-08', HOME, api.fetchRates, { convert: false });

      expect(api.calls).toHaveLength(0);
      expect(result.ratesAvailable).toBe(false);
      expect(result.ratesApproximate).toBe(false);
      expect(result.unconvertedCount).toBe(0);
      expect(result.currency).toBe(HOME);
      expect(result.transactions.map((t) => [t.counterparty, t.amountCents, t.currency, t.category, t.convertedAmountCents])).toEqual([
        ['Netflix', -200, HOME, 'subscriptions', null],
        ['REWE Markt', -100, FOREIGN, 'groceries', null],
      ]);
    });

    it('is not affected by a rate outage or by a currency the rate service does not know', async () => {
      const UNKNOWN = 'ZWD';
      await prisma.transaction.createMany({
        data: [tx(userId, '2026-08-01', -100, UNKNOWN), tx(userId, '2026-08-02', -200, FOREIGN)],
      });
      const failing: FetchRates = async (base, quote) => {
        if (base === UNKNOWN) throw new InvalidCurrencyError(`Unsupported currency: ${base}/${quote}`);
        throw new RateServiceError('down');
      };

      const result = await getMonthlyTransactions(userId, '2026-08', HOME, failing, { convert: false });

      expect(result.transactions).toHaveLength(2);
    });

    it('still picks the most common currency of the month for its answer', async () => {
      await prisma.transaction.createMany({
        data: [tx(userId, '2026-08-01', -100, FOREIGN), tx(userId, '2026-08-02', -200, FOREIGN), tx(userId, '2026-08-03', -300, HOME)],
      });

      const result = await getMonthlyTransactions(userId, '2026-08', undefined, fakeApi({}).fetchRates, { convert: false });

      expect(result.currency).toBe(FOREIGN);
    });

    it('converts as usual when convert is true or left out', async () => {
      await prisma.transaction.createMany({ data: [tx(userId, '2026-08-01', -100, FOREIGN)] });
      const api = fakeApi({ '2026-08-01': 2 });

      const withTrue = await getMonthlyTransactions(userId, '2026-08', HOME, api.fetchRates, { convert: true });
      const without = await getMonthlyTransactions(userId, '2026-08', HOME, fakeApi({ '2026-08-01': 2 }).fetchRates);

      expect(withTrue.transactions[0]!.convertedAmountCents).toBe(-200);
      expect(without.transactions[0]!.convertedAmountCents).toBe(-200);
    });
  });
});
