import { findLatestTransactionDate, findTransactionsInRange } from '../db/transactionRepository.js';
import { categorize } from '../domain/categorization/categorize.js';
import { computeCategoryChanges, type CategoryChange } from '../domain/categoryChanges/computeCategoryChanges.js';
import { comparisonWindows } from '../domain/comparison/compareMonths.js';
import { convertRowsToCurrency } from './convertRows.js';
import type { FetchRates } from './frankfurterClient.js';
import { mostCommonCurrency } from './monthlyComparisonService.js';

export type CategoryChanges = {
  month: string;
  currency: string;
  hasTransactions: boolean;
  changes: CategoryChange[];
  ratesApproximate: boolean; // true when a day used an older cached rate because the API had none
  unconvertedCount: number; // transactions left out because the rate service does not know their currency
};

const DEFAULT_CURRENCY = 'EUR';

// The month is that of the user's latest transaction, compared up to that day with the same days of
// the month before. Every transaction is converted with the rate of its own day, like the monthly
// comparison, and categories are worked out here, not stored.
export async function getCategoryChanges(
  userId: string,
  requestedCurrency?: string,
  fetchRates?: FetchRates,
): Promise<CategoryChanges> {
  const latest = await findLatestTransactionDate(userId);
  if (!latest) {
    return {
      month: new Date().toISOString().slice(0, 7),
      currency: requestedCurrency?.toUpperCase() ?? DEFAULT_CURRENCY,
      hasTransactions: false,
      changes: [],
      ratesApproximate: false,
      unconvertedCount: 0,
    };
  }

  const { current, previous } = comparisonWindows(latest);
  const rows = await findTransactionsInRange(userId, previous.start, current.end);
  const currency = requestedCurrency?.toUpperCase() ?? mostCommonCurrency(rows) ?? DEFAULT_CURRENCY;

  // A row in a currency the rate service does not know has no converted amount. It is left out of
  // the changes and counted, so the page can say so.
  const results = await convertRowsToCurrency(rows, currency, fetchRates);
  const unconvertedCount = results.filter((result) => result.amountCents === null).length;
  const converted = results.flatMap(
    ({ row, amountCents, approximate }) =>
      amountCents === null
        ? []
        : [{ date: row.date, category: categorize(row), amountCents, approximate }],
  );

  const within = (window: { start: string; end: string }) =>
    converted.filter((c) => c.date >= window.start && c.date < window.end);

  return {
    month: latest.slice(0, 7),
    currency,
    hasTransactions: true,
    changes: computeCategoryChanges(within(previous), within(current)),
    ratesApproximate: converted.some((c) => c.approximate),
    unconvertedCount,
  };
}
