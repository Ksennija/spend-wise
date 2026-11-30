import { prisma } from '../db/client.js';
import { pool } from '../db/pool.js';
import { createUser, findUserByEmail } from '../db/userRepository.js';
import type { FetchRates } from './frankfurterClient.js';
import { getMonthlySpending } from './monthlySpendingService.js';

const EMAIL = 'monthly-spending-service@example.com';
// An unusual code so the tests never touch real cached rates.
const HOME = 'ZYC';

function tx(userId: string, date: string, amountCents: number, details = 'Test') {
  return { userId, date: new Date(`${date}T00:00:00Z`), amountCents, currency: HOME, counterparty: 'Shop', details };
}

const noRates: FetchRates = async () => [];

describe('getMonthlySpending', () => {
  let userId: string;

  beforeEach(async () => {
    await createUser(EMAIL, 'hashed-password');
    userId = (await findUserByEmail(EMAIL))!.id;
  });

  afterEach(async () => {
    await prisma.user.deleteMany({ where: { email: EMAIL } });
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it('gives the spending of the six months that end with the month, oldest first, 0 for an empty month', async () => {
    await prisma.transaction.createMany({
      data: [
        tx(userId, '2026-02-28', -9999), // before the six months
        tx(userId, '2026-03-01', -1000), // first day of the first month
        tx(userId, '2026-03-05', 300000, 'Salary'), // income is not spending
        tx(userId, '2026-05-10', -2000),
        tx(userId, '2026-05-11', 500, 'Refund'), // gives spending back
        tx(userId, '2026-08-31', -700), // last day of the last month
        tx(userId, '2026-09-01', -9999), // after the six months
      ],
    });

    const result = await getMonthlySpending(userId, '2026-08', HOME, noRates);

    expect(result.month).toBe('2026-08');
    expect(result.currency).toBe(HOME);
    expect(result.months).toEqual([
      { month: '2026-03', spendingCents: 1000 },
      { month: '2026-04', spendingCents: 0 },
      { month: '2026-05', spendingCents: 1500 },
      { month: '2026-06', spendingCents: 0 },
      { month: '2026-07', spendingCents: 0 },
      { month: '2026-08', spendingCents: 700 },
    ]);
    expect(result.ratesApproximate).toBe(false);
    expect(result.unconvertedCount).toBe(0);
  });

  it('uses the month of the latest transaction when no month is given', async () => {
    await prisma.transaction.createMany({ data: [tx(userId, '2026-07-10', -100)] });

    const result = await getMonthlySpending(userId, undefined, HOME, noRates);

    expect(result.month).toBe('2026-07');
    expect(result.months.at(-1)).toEqual({ month: '2026-07', spendingCents: 100 });
  });

  it("never counts another user's transactions", async () => {
    await createUser('monthly-spending-other@example.com', 'hashed-password');
    const other = (await findUserByEmail('monthly-spending-other@example.com'))!.id;
    await prisma.transaction.createMany({ data: [tx(other, '2026-08-10', -5000)] });

    try {
      const result = await getMonthlySpending(userId, '2026-08', HOME, noRates);
      expect(result.months.at(-1)).toEqual({ month: '2026-08', spendingCents: 0 });
    } finally {
      await prisma.user.deleteMany({ where: { email: 'monthly-spending-other@example.com' } });
    }
  });
});
