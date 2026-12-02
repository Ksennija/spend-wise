import { compareTotals, summarize, type Totals } from '../comparison/compareMonths.js';
import type { MonthAmount } from '../comparison/monthlySpending.js';

export type MonthHistory = { month: string } & Totals;

export type YearlyHistory = {
  months: MonthHistory[]; // January first, always twelve
  totals: Totals;
  previousTotals: Totals;
  change: { incomePercent: number | null; spendingPercent: number | null };
  savingsRatePercent: number | null; // null when the year has no income
  bestMonth: { month: string; savingsRatePercent: number } | null;
};

// 2026 gives 2026-01 to 2026-12.
export function monthsOfYear(year: number): string[] {
  return Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
}

function totalsOf(rows: MonthAmount[]): Totals {
  return summarize(
    rows.filter((row) => !row.isRefund).map((row) => row.amountCents),
    rows.filter((row) => row.isRefund).map((row) => row.amountCents),
  );
}

// The share of the income that is kept, as a whole percent. Null without income.
function savingsRate(totals: Totals): number | null {
  if (totals.incomeCents <= 0) return null;
  return Math.round((totals.netCents / totals.incomeCents) * 100) + 0; // + 0 turns -0 into 0
}

// The twelve months of the year, the totals of the year and of the year before, and the figures
// the History page shows. The rows may hold other years too: only these two are used. The rules of
// income, spending and refunds are those of the monthly comparison.
export function buildYearlyHistory(rows: MonthAmount[], year: number): YearlyHistory {
  const months = monthsOfYear(year).map((month) => ({
    month,
    ...totalsOf(rows.filter((row) => row.month === month)),
  }));
  const totals = totalsOf(rows.filter((row) => row.month.startsWith(`${year}-`)));
  const previousTotals = totalsOf(rows.filter((row) => row.month.startsWith(`${year - 1}-`)));
  const { incomePercent, spendingPercent } = compareTotals(totals, previousTotals);

  // The earlier month wins a tie, because only a higher rate replaces the best one.
  let best: { month: string; rate: number } | null = null;
  for (const month of months) {
    if (month.incomeCents <= 0) continue;
    const rate = month.netCents / month.incomeCents;
    if (best === null || rate > best.rate) best = { month: month.month, rate };
  }

  return {
    months,
    totals,
    previousTotals,
    change: { incomePercent, spendingPercent },
    savingsRatePercent: savingsRate(totals),
    bestMonth: best && {
      month: best.month,
      savingsRatePercent: Math.round(best.rate * 100) + 0,
    },
  };
}
