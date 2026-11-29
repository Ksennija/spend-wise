import { prisma } from '../db/client.js';
import { pool } from '../db/pool.js';
import { convertRowsToCurrency } from './convertRows.js';
import type { FetchRates } from './frankfurterClient.js';
import { InvalidCurrencyError, RateServiceError } from './currencyConversionService.js';

// Unusual codes so the tests never touch real cached rates.
const TARGET = 'ZUB';
const FOREIGN = 'ZUA';
const UNKNOWN = 'ZUC'; // the fake rate service does not know this one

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

const row = (date: string, amountCents: number, currency: string) => ({ date, amountCents, currency });

describe('convertRowsToCurrency', () => {
  beforeEach(async () => {
    await prisma.exchangeRate.deleteMany({ where: { base: FOREIGN } });
  });

  afterEach(async () => {
    await prisma.exchangeRate.deleteMany({ where: { base: FOREIGN } });
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it('converts each row with the rate of its own day', async () => {
    const api = fakeApi({ '2026-08-01': 2, '2026-08-02': 3 });
    const rows = [row('2026-08-01', 1000, FOREIGN), row('2026-08-02', 1000, FOREIGN)];

    const result = await convertRowsToCurrency(rows, TARGET, api.fetchRates);

    expect(result.map((r) => r.amountCents)).toEqual([2000, 3000]);
    expect(result.every((r) => r.approximate === false)).toBe(true);
  });

  it('keeps the order of the rows when currencies are mixed', async () => {
    const api = fakeApi({ '2026-08-01': 2 });
    const rows = [
      row('2026-08-01', 100, TARGET),
      row('2026-08-01', 500, FOREIGN),
      row('2026-08-01', 300, TARGET),
    ];

    const result = await convertRowsToCurrency(rows, TARGET, api.fetchRates);

    expect(result.map((r) => r.row)).toEqual(rows);
    expect(result.map((r) => r.amountCents)).toEqual([100, 1000, 300]);
  });

  it('gives the row back as it came in, with its extra fields', async () => {
    const api = fakeApi({ '2026-08-01': 2 });
    const rows = [{ ...row('2026-08-01', 500, FOREIGN), id: 'abc', counterparty: 'Shop' }];

    const result = await convertRowsToCurrency(rows, TARGET, api.fetchRates);

    expect(result[0]!.row).toBe(rows[0]);
  });

  it('does not call the API for rows already in the target currency', async () => {
    const api = fakeApi({});

    const result = await convertRowsToCurrency([row('2026-08-01', -750, TARGET)], TARGET, api.fetchRates);

    expect(result[0]!.amountCents).toBe(-750);
    expect(api.calls).toHaveLength(0);
  });

  it('needs one API request for all the days of one foreign currency', async () => {
    const api = fakeApi({ '2026-08-01': 2, '2026-08-02': 2, '2026-08-03': 2 });
    const rows = [row('2026-08-01', 1, FOREIGN), row('2026-08-03', 1, FOREIGN), row('2026-08-02', 1, FOREIGN)];

    await convertRowsToCurrency(rows, TARGET, api.fetchRates);

    expect(api.calls).toHaveLength(1);
  });

  it('gives a refund exactly the negative of the matching payment', async () => {
    const api = fakeApi({ '2026-08-01': 0.333 });

    const result = await convertRowsToCurrency(
      [row('2026-08-01', -1001, FOREIGN), row('2026-08-01', 1001, FOREIGN)],
      TARGET,
      api.fetchRates,
    );

    expect(result[1]!.amountCents).toBe(-result[0]!.amountCents!);
  });

  it('marks a row approximate when its day used an older cached rate', async () => {
    await prisma.exchangeRate.create({
      data: { date: new Date('2026-08-01T00:00:00Z'), base: FOREIGN, quote: TARGET, rate: 2 },
    });

    const result = await convertRowsToCurrency([row('2026-08-03', 100, FOREIGN)], TARGET, fakeApi({}).fetchRates);

    expect(result[0]!.amountCents).toBe(200);
    expect(result[0]!.approximate).toBe(true);
  });

  it('fails when a rate is missing and no older one exists', async () => {
    await expect(
      convertRowsToCurrency([row('2026-08-03', 100, FOREIGN)], TARGET, fakeApi({}).fetchRates),
    ).rejects.toThrow(RateServiceError);
  });

  it('returns an empty list for no rows', async () => {
    expect(await convertRowsToCurrency([], TARGET, fakeApi({}).fetchRates)).toEqual([]);
  });

  describe('a currency the rate service does not know', () => {
    // Like the real service: a pair with a currency it does not know is "unknown currency", and it
    // does not say which of the two it means.
    function fakeApiWithUnknown(unknown: string, rates: Record<string, number> = { '2026-08-01': 2 }) {
      const calls: [string, string][] = [];
      const fetchRates: FetchRates = async (base, quote, from, to) => {
        calls.push([base, quote]);
        if (base === unknown || quote === unknown) throw new InvalidCurrencyError(`Unsupported currency: ${base}/${quote}`);
        return Object.entries(rates)
          .filter(([date]) => date >= from && date <= to)
          .map(([date, rate]) => ({ date, rate }));
      };
      return { fetchRates, calls };
    }

    it('leaves the rows of an unknown currency unconverted and converts the others', async () => {
      const api = fakeApiWithUnknown(UNKNOWN);
      const rows = [row('2026-08-01', 500, FOREIGN), row('2026-08-01', 700, UNKNOWN), row('2026-08-01', 300, TARGET)];

      const result = await convertRowsToCurrency(rows, TARGET, api.fetchRates);

      expect(result.map((r) => r.amountCents)).toEqual([1000, null, 300]);
      expect(result.map((r) => r.row)).toEqual(rows);
      expect(result[1]!.approximate).toBe(false);
    });

    it('does not let a typo hide the rest: every row of the unknown currency is left out', async () => {
      const api = fakeApiWithUnknown(UNKNOWN);
      const rows = [row('2026-08-01', 700, UNKNOWN), row('2026-08-02', -100, UNKNOWN)];

      const result = await convertRowsToCurrency(rows, TARGET, api.fetchRates);

      expect(result.map((r) => r.amountCents)).toEqual([null, null]);
    });

    it('raises the error when it is the target currency that the service does not know', async () => {
      const api = fakeApiWithUnknown(UNKNOWN);

      await expect(
        convertRowsToCurrency([row('2026-08-01', 500, FOREIGN)], UNKNOWN, api.fetchRates),
      ).rejects.toThrow(InvalidCurrencyError);
    });

    it('asks about the target on its own once, however many currencies fail', async () => {
      const api = fakeApiWithUnknown(UNKNOWN);
      const another = 'ZUD';
      const failing: FetchRates = async (base, quote, from, to) => {
        if (base === another) throw new InvalidCurrencyError(`Unsupported currency: ${base}/${quote}`);
        return api.fetchRates(base, quote, from, to);
      };
      const rows = [row('2026-08-01', 1, UNKNOWN), row('2026-08-01', 1, another), row('2026-08-01', 1, FOREIGN)];

      await convertRowsToCurrency(rows, TARGET, failing);

      const probes = api.calls.filter(([base, quote]) => base === TARGET && quote === 'EUR');
      expect(probes).toHaveLength(1);
    });

    it('does not ask about the target when nothing fails', async () => {
      const api = fakeApiWithUnknown(UNKNOWN);

      await convertRowsToCurrency([row('2026-08-01', 500, FOREIGN)], TARGET, api.fetchRates);

      expect(api.calls).toEqual([[FOREIGN, TARGET]]);
    });

    it('needs no question about the target when the target is EUR, which the service always knows', async () => {
      const api = fakeApiWithUnknown(UNKNOWN);

      const result = await convertRowsToCurrency([row('2026-08-01', 500, UNKNOWN)], 'EUR', api.fetchRates);

      expect(result[0]!.amountCents).toBeNull();
      expect(api.calls).toEqual([[UNKNOWN, 'EUR']]);
    });

    it('raises a rate service error, not an answer about the currency, when the service is down for the question', async () => {
      let call = 0;
      const flaky: FetchRates = async (base, quote) => {
        call += 1;
        if (call === 1) throw new InvalidCurrencyError(`Unsupported currency: ${base}/${quote}`);
        throw new RateServiceError('down');
      };

      await expect(convertRowsToCurrency([row('2026-08-01', 500, UNKNOWN)], TARGET, flaky)).rejects.toThrow(
        RateServiceError,
      );
    });

    it('still raises a rate service error for an outage, with no probe', async () => {
      const down: FetchRates = async () => {
        throw new RateServiceError('down');
      };

      await expect(convertRowsToCurrency([row('2026-08-01', 500, FOREIGN)], TARGET, down)).rejects.toThrow(
        RateServiceError,
      );
    });
  });
});
