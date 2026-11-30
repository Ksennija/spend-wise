import { prisma } from '../db/client.js';
import { pool } from '../db/pool.js';
import { createUser, findUserByEmail } from '../db/userRepository.js';
import { InvalidCurrencyError, RateServiceError } from './currencyConversionService.js';
import type { FetchRates } from './frankfurterClient.js';
import { getMonthlyComparison } from './monthlyComparisonService.js';

const EMAIL = 'comparison-service@example.com';
// Unusual codes so the tests never touch real cached rates.
const HOME = 'ZYB';
const FOREIGN = 'ZYA';

function tx(
  userId: string,
  date: string,
  amountCents: number,
  currency: string,
  counterparty = 'Shop',
  details = 'Test',
) {
  return { userId, date: new Date(`${date}T00:00:00Z`), amountCents, currency, counterparty, details };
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

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

describe('getMonthlyComparison', () => {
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

  it('converts each foreign transaction at its own day with one API request for both months', async () => {
    await prisma.transaction.createMany({
      data: [
        tx(userId, '2026-07-10', -500, FOREIGN),
        tx(userId, '2026-08-12', -1000, FOREIGN),
        tx(userId, '2026-08-01', -100, HOME),
      ],
    });
    const api = fakeApi({ '2026-07-10': 2, '2026-08-12': 3 });

    const result = await getMonthlyComparison(userId, '2026-08', HOME, api.fetchRates);

    expect(result.previous.spendingCents).toBe(1000);
    expect(result.current.spendingCents).toBe(3100);
    expect(api.calls).toEqual([[FOREIGN, HOME, '2026-07-10', '2026-08-12']]);
  });

  it('reduces spending by a refund from an unknown merchant instead of counting it as income (Test Case 1)', async () => {
    await prisma.transaction.createMany({
      data: [
        tx(userId, '2026-08-01', 300000, HOME, 'Acme GmbH', 'Salary'),
        tx(userId, '2026-08-05', -5000, HOME, 'Local Shop', 'Purchase'),
        tx(userId, '2026-08-10', 1500, HOME, 'Local Shop', 'Refund'),
      ],
    });

    const result = await getMonthlyComparison(userId, '2026-08', HOME, fakeApi({}).fetchRates);

    expect(result.current).toEqual({ spendingCents: 3500, incomeCents: 300000, netCents: 296500 });
  });

  it('converts today at yesterday\'s cached rate when the API is down and reports approximate rates (Criterion 1)', async () => {
    const today = daysAgo(0);
    await prisma.exchangeRate.create({
      data: { base: FOREIGN, quote: HOME, date: new Date(`${daysAgo(1)}T00:00:00Z`), rate: 2 },
    });
    await prisma.transaction.createMany({ data: [tx(userId, today, -1000, FOREIGN)] });
    const apiDown: FetchRates = async () => {
      throw new RateServiceError('Rate API is down');
    };

    const result = await getMonthlyComparison(userId, today.slice(0, 7), HOME, apiDown);

    expect(result.current.spendingCents).toBe(2000);
    expect(result.ratesApproximate).toBe(true);
  });

  it('does not call the API again once the rates are cached', async () => {
    await prisma.transaction.createMany({ data: [tx(userId, '2026-08-12', -1000, FOREIGN)] });
    const api = fakeApi({ '2026-08-12': 3 });

    await getMonthlyComparison(userId, '2026-08', HOME, api.fetchRates);
    await getMonthlyComparison(userId, '2026-08', HOME, api.fetchRates);

    expect(api.calls).toHaveLength(1);
  });

  it('defaults to EUR when the user has no transactions', async () => {
    const result = await getMonthlyComparison(userId, '2026-08', undefined, fakeApi({}).fetchRates);

    expect(result.currency).toBe('EUR');
  });

  it('fails when a rate is unavailable, rather than reporting incomplete totals', async () => {
    await prisma.transaction.createMany({ data: [tx(userId, '2026-08-12', -1000, FOREIGN)] });

    await expect(getMonthlyComparison(userId, '2026-08', HOME, fakeApi({}).fetchRates)).rejects.toThrow(
      RateServiceError,
    );
  });

  it('leaves out the transactions of a currency the rate service does not know, and counts them', async () => {
    const UNKNOWN = 'ZYD';
    await prisma.transaction.createMany({
      data: [tx(userId, '2026-08-10', -5000, HOME), tx(userId, '2026-08-11', -700, UNKNOWN)],
    });
    const fetchRates: FetchRates = async (base, quote) => {
      if (base === UNKNOWN || quote === UNKNOWN) throw new InvalidCurrencyError(`Unsupported currency: ${base}/${quote}`);
      return [];
    };

    const result = await getMonthlyComparison(userId, '2026-08', HOME, fetchRates);

    expect(result.unconvertedCount).toBe(1);
    expect(result.current.spendingCents).toBe(5000);
    expect(result.currency).toBe(HOME);
  });

  it('counts none when every currency can be converted', async () => {
    await prisma.transaction.createMany({ data: [tx(userId, '2026-08-10', -5000, HOME)] });

    const result = await getMonthlyComparison(userId, '2026-08', HOME, fakeApi({}).fetchRates);

    expect(result.unconvertedCount).toBe(0);
  });

  it('reports the category with the most spending in the month, with its share of the spending', async () => {
    await prisma.transaction.createMany({
      data: [
        tx(userId, '2026-08-01', -8000, HOME, 'Landlord', 'Rent August'),
        tx(userId, '2026-08-05', -2000, HOME, 'REWE', 'Groceries'),
        tx(userId, '2026-08-06', 300000, HOME, 'Employer', 'Salary'),
        tx(userId, '2026-07-05', -90000, HOME, 'REWE', 'Groceries'),
      ],
    });

    const result = await getMonthlyComparison(userId, '2026-08', HOME, fakeApi({}).fetchRates);

    expect(result.largestCategory).toEqual({ category: 'housing', spendingCents: 8000, percent: 80 });
    expect(result.categories).toEqual([
      { category: 'housing', spendingCents: 8000, percent: 80 },
      { category: 'groceries', spendingCents: 2000, percent: 20 },
    ]);
  });

  it('has no largest category in a month without spending', async () => {
    await prisma.transaction.createMany({ data: [tx(userId, '2026-08-06', 300000, HOME, 'Employer', 'Salary')] });

    const result = await getMonthlyComparison(userId, '2026-08', HOME, fakeApi({}).fetchRates);

    expect(result.largestCategory).toBeNull();
    expect(result.categories).toEqual([]);
  });
});
