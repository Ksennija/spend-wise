import { findTransactionAmounts, type TransactionAmount } from '../db/transactionRepository.js';
import {
  compareTotals,
  monthBounds,
  previousMonth,
  summarize,
  type Change,
  type Totals,
} from '../domain/comparison/compareMonths.js';
import { categorize } from '../domain/categorization/categorize.js';
import { categoryBreakdown, type CategorySpending } from '../domain/comparison/largestCategory.js';
import { convertRowsToCurrency } from './convertRows.js';
import { resolveMonth } from './resolveMonth.js';
import type { FetchRates } from './frankfurterClient.js';

export type MonthlyComparison = {
  month: string;
  previousMonth: string;
  currency: string;
  current: Totals;
  previous: Totals;
  change: Change;
  largestCategory: CategorySpending | null; // of the month, null when there is no spending
  categories: CategorySpending[]; // every category with spending in the month, largest first
  ratesApproximate: boolean; // true when a day used an older cached rate because the API had none
  unconvertedCount: number; // transactions left out because the rate service does not know their currency
};

const DEFAULT_CURRENCY = 'EUR';

export function mostCommonCurrency(rows: TransactionAmount[]): string | undefined {
  const counts = new Map<string, number>();
  for (const { currency } of rows) counts.set(currency, (counts.get(currency) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
}

// Every transaction is converted with the rate of its own day (see convertRowsToCurrency), so the
// totals of a month do not shift when rates move later.
export async function getMonthlyComparison(
  userId: string,
  requestedMonth: string | undefined,
  requestedCurrency?: string,
  fetchRates?: FetchRates,
): Promise<MonthlyComparison> {
  const month = await resolveMonth(userId, requestedMonth);
  const previous = previousMonth(month);
  const rows = await findTransactionAmounts(
    userId,
    monthBounds(previous).start,
    monthBounds(month).end,
  );
  const currency = requestedCurrency?.toUpperCase() ?? mostCommonCurrency(rows) ?? DEFAULT_CURRENCY;

  // A row in a currency the rate service does not know has no converted amount. It is left out of
  // the totals and counted, so the page can say so.
  const results = await convertRowsToCurrency(rows, currency, fetchRates);
  const unconvertedCount = results.filter((result) => result.amountCents === null).length;
  const converted = results.flatMap(
    ({ row, amountCents, approximate }) =>
      amountCents === null
        ? []
        : [
            {
              month: row.date.slice(0, 7),
              category: categorize(row),
              amountCents,
              approximate,
              // Money in that is not income (a refund) gives spending back instead of adding income.
              isRefund: row.amountCents > 0 && categorize(row) !== 'income',
            },
          ],
  );

  const totalsOf = (m: string) => {
    const inMonth = converted.filter((c) => c.month === m);
    return summarize(
      inMonth.filter((c) => !c.isRefund).map((c) => c.amountCents),
      inMonth.filter((c) => c.isRefund).map((c) => c.amountCents),
    );
  };
  const currentTotals = totalsOf(month);
  const previousTotals = totalsOf(previous);

  const categories = categoryBreakdown(converted.filter((c) => c.month === month));

  return {
    month,
    previousMonth: previous,
    currency,
    current: currentTotals,
    previous: previousTotals,
    change: compareTotals(currentTotals, previousTotals),
    largestCategory: categories[0] ?? null,
    categories,
    ratesApproximate: converted.some((c) => c.approximate),
    unconvertedCount,
  };
}
