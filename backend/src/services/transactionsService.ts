import { findTransactionsInRange, type TransactionListItem } from '../db/transactionRepository.js';
import { categorize } from '../domain/categorization/categorize.js';
import type { Category } from '../domain/categorization/rules.js';
import { monthBounds } from '../domain/comparison/compareMonths.js';
import { convertRowsToCurrency } from './convertRows.js';
import { RateServiceError } from './currencyConversionService.js';
import type { FetchRates } from './frankfurterClient.js';
import { mostCommonCurrency } from './monthlyComparisonService.js';
import { resolveMonth } from './resolveMonth.js';

export type CategorizedTransaction = TransactionListItem & { category: Category };
export type ConvertedTransaction = CategorizedTransaction & {
  convertedAmountCents: number | null; // in `currency`; null when the rates were not available
};
export type MonthlyTransactions = {
  month: string;
  currency: string; // the currency of the converted amounts
  ratesAvailable: boolean; // false when the rate service could not answer: the list is still complete
  ratesApproximate: boolean; // true when a day used an older cached rate because the API had none
  // Transactions whose own currency the rate service does not know. They stay in the list with a
  // null converted amount. Zero when the rates were not available at all: that case has its own flag.
  unconvertedCount: number;
  transactions: ConvertedTransaction[];
};

const DEFAULT_CURRENCY = 'EUR';

// Categories are worked out here on every read, not stored. Each transaction keeps its own amount
// and currency and also gets its amount converted into one currency with the rate of its own day,
// for totals. When no currency is asked for, the most common currency of the month is used.
// A rate outage must not hide the list, so the list is then returned without converted amounts.
export async function getMonthlyTransactions(
  userId: string,
  requestedMonth: string | undefined,
  requestedCurrency?: string,
  fetchRates?: FetchRates,
): Promise<MonthlyTransactions> {
  const month = await resolveMonth(userId, requestedMonth);
  const { start, end } = monthBounds(month);
  const rows = await findTransactionsInRange(userId, start, end);
  const currency = requestedCurrency?.toUpperCase() ?? mostCommonCurrency(rows) ?? DEFAULT_CURRENCY;
  const categorized = rows.map((row) => ({ ...row, category: categorize(row) }));

  try {
    const converted = await convertRowsToCurrency(categorized, currency, fetchRates);
    return {
      month,
      currency,
      ratesAvailable: true,
      ratesApproximate: converted.some((c) => c.approximate),
      unconvertedCount: converted.filter((c) => c.amountCents === null).length,
      transactions: converted.map(({ row, amountCents }) => ({ ...row, convertedAmountCents: amountCents })),
    };
  } catch (error) {
    if (!(error instanceof RateServiceError)) throw error; // an unknown currency is the caller's mistake
    return {
      month,
      currency,
      ratesAvailable: false,
      ratesApproximate: false,
      unconvertedCount: 0,
      transactions: categorized.map((row) => ({ ...row, convertedAmountCents: null })),
    };
  }
}
