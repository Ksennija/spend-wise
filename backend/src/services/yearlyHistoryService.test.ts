import { prisma } from '../db/client.js';
import { pool } from '../db/pool.js';
import { createUser, findUserByEmail } from '../db/userRepository.js';
import type { FetchRates } from './frankfurterClient.js';
import { getYearlyHistory } from './yearlyHistoryService.js';

const EMAIL = 'yearly-history-service@example.com';
const OTHER_EMAIL = 'yearly-history-other@example.com';
// An unusual code so the tests never touch real cached rates.
const HOME = 'ZYD';

function tx(userId: string, date: string, amountCents: number, details = 'Test') {
  return { userId, date: new Date(`${date}T00:00:00Z`), amountCents, currency: HOME, counterparty: 'Shop', details };
}

const noRates: FetchRates = async () => [];

describe('getYearlyHistory', () => {
  let userId: string;

  beforeEach(async () => {
    await createUser(EMAIL, 'hashed-password');
    userId = (await findUserByEmail(EMAIL))!.id;
  });

  afterEach(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [EMAIL, OTHER_EMAIL] } } });
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it('gives the twelve months of the year with income, spending and net, and compares with the year before', async () => {
    await prisma.transaction.createMany({
      data: [
        tx(userId, '2024-12-31', -9999), // two years before: not used
        tx(userId, '2025-06-10', 80000, 'Salary'), // the year before
        tx(userId, '2025-06-11', -50000),
        tx(userId, '2026-01-01', 100000, 'Salary'), // first day of the year
        tx(userId, '2026-01-15', -20000),
        tx(userId, '2026-03-05', -10000),
        tx(userId, '2026-03-06', 2500, 'Refund'), // gives spending back
        tx(userId, '2026-12-31', -5000), // last day of the year
        tx(userId, '2027-01-01', -9999), // after the year
      ],
    });

    const result = await getYearlyHistory(userId, 2026, HOME, noRates);

    expect(result.year).toBe(2026);
    expect(result.currency).toBe(HOME);
    expect(result.months).toHaveLength(12);
    expect(result.months[0]).toEqual({ month: '2026-01', incomeCents: 100000, spendingCents: 20000, netCents: 80000 });
    expect(result.months[1]).toEqual({ month: '2026-02', incomeCents: 0, spendingCents: 0, netCents: 0 });
    expect(result.months[2]).toEqual({ month: '2026-03', incomeCents: 0, spendingCents: 7500, netCents: -7500 });
    expect(result.months[11]).toEqual({ month: '2026-12', incomeCents: 0, spendingCents: 5000, netCents: -5000 });
    expect(result.totals).toEqual({ incomeCents: 100000, spendingCents: 32500, netCents: 67500 });
    expect(result.previousTotals).toEqual({ incomeCents: 80000, spendingCents: 50000, netCents: 30000 });
    expect(result.change).toEqual({ incomePercent: 25, spendingPercent: -35 });
    expect(result.savingsRatePercent).toBe(68); // 67500 / 100000, rounded
    expect(result.bestMonth).toEqual({ month: '2026-01', savingsRatePercent: 80 });
    expect(result.ratesApproximate).toBe(false);
    expect(result.unconvertedCount).toBe(0);
  });

  it('lists the years with transactions, newest first', async () => {
    await prisma.transaction.createMany({
      data: [tx(userId, '2024-05-01', -100), tx(userId, '2026-05-01', -100), tx(userId, '2026-06-01', -100)],
    });

    const result = await getYearlyHistory(userId, 2026, HOME, noRates);

    expect(result.years).toEqual([2026, 2024]);
  });

  it('uses the year of the latest transaction when no year is given', async () => {
    await prisma.transaction.createMany({ data: [tx(userId, '2025-07-10', -100), tx(userId, '2026-02-10', -300)] });

    const result = await getYearlyHistory(userId, undefined, HOME, noRates);

    expect(result.year).toBe(2026);
    expect(result.months[1].spendingCents).toBe(300);
  });

  it('gives a user without transactions twelve zero months and no years', async () => {
    const result = await getYearlyHistory(userId, 2026, HOME, noRates);

    expect(result.years).toEqual([]);
    expect(result.months).toHaveLength(12);
    expect(result.totals).toEqual({ incomeCents: 0, spendingCents: 0, netCents: 0 });
    expect(result.savingsRatePercent).toBeNull();
  });

  it("never counts another user's transactions", async () => {
    await createUser(OTHER_EMAIL, 'hashed-password');
    const other = (await findUserByEmail(OTHER_EMAIL))!.id;
    await prisma.transaction.createMany({ data: [tx(other, '2026-08-10', -5000)] });

    const result = await getYearlyHistory(userId, 2026, HOME, noRates);

    expect(result.totals.spendingCents).toBe(0);
    expect(result.years).toEqual([]);
  });
});
