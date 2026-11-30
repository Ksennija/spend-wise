import { previousMonth, summarize } from './compareMonths.js';

export type MonthlySpending = { month: string; spendingCents: number };

export type MonthAmount = {
  month: string; // YYYY-MM
  amountCents: number;
  isRefund: boolean; // money in that gives spending back instead of being income
};

// The `count` months that end with `month`, oldest first: 2026-11 and 3 give 09, 10, 11.
export function monthsEndingAt(month: string, count: number): string[] {
  const months = [month];
  while (months.length < count) months.unshift(previousMonth(months[0]));
  return months;
}

// The spending of each of the months, oldest first, with the rule of the monthly comparison: money
// out minus refunds. A month without transactions has spending 0.
export function spendingByMonth(rows: MonthAmount[], months: string[]): MonthlySpending[] {
  return months.map((month) => {
    const inMonth = rows.filter((row) => row.month === month);
    const { spendingCents } = summarize(
      inMonth.filter((row) => !row.isRefund).map((row) => row.amountCents),
      inMonth.filter((row) => row.isRefund).map((row) => row.amountCents),
    );
    return { month, spendingCents };
  });
}
