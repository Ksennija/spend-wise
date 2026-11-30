import { monthsEndingAt, spendingByMonth } from './monthlySpending.js';

describe('monthsEndingAt', () => {
  it('lists the months oldest first, across a year boundary', () => {
    expect(monthsEndingAt('2026-02', 4)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
    expect(monthsEndingAt('2026-08', 1)).toEqual(['2026-08']);
  });
});

describe('spendingByMonth', () => {
  it('sums money out per month, takes refunds off and gives 0 to an empty month', () => {
    const rows = [
      { month: '2026-07', amountCents: -1000, isRefund: false },
      { month: '2026-07', amountCents: 30000, isRefund: false }, // income
      { month: '2026-07', amountCents: 400, isRefund: true },
      { month: '2026-09', amountCents: -2500, isRefund: false },
      { month: '2026-05', amountCents: -9999, isRefund: false }, // not one of the months
    ];

    expect(spendingByMonth(rows, ['2026-07', '2026-08', '2026-09'])).toEqual([
      { month: '2026-07', spendingCents: 600 },
      { month: '2026-08', spendingCents: 0 },
      { month: '2026-09', spendingCents: 2500 },
    ]);
  });
});
