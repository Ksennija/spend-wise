import { prisma } from '../db/client.js';
import { pool } from '../db/pool.js';
import { convertRowsToCurrency } from './convertRows.js';
import type { FetchRates } from './frankfurterClient.js';
import { RateServiceError } from './currencyConversionService.js';

// Unusual codes so the tests never touch real cached rates.
const TARGET = 'ZXB';
const FOREIGN = 'ZXA';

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

    expect(result[1]!.amountCents).toBe(-result[0]!.amountCents);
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
});
