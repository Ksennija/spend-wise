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

export type TransactionsOptions = {
  // false: do not convert at all, for a caller that only needs the rows themselves (such as the
  // newest transactions on the Overview). No exchange rate is looked up, so a rate outage or an
  // unknown currency cannot affect the answer.
  convert?: boolean;
};

// The rows without converted amounts: a rate outage, or a caller that did not ask for conversion.
function withoutConversion(
  month: string,
  currency: string,
  rows: CategorizedTransaction[],
): MonthlyTransactions {
  return {
    month,
    currency,
    ratesAvailable: false,
    ratesApproximate: false,
    unconvertedCount: 0,
    transactions: rows.map((row) => ({ ...row, convertedAmountCents: null })),
  };
}

// Categories are worked out here on every read, not stored. Each transaction keeps its own amount
// and currency and also gets its amount converted into one currency with the rate of its own day,
// for totals. When no currency is asked for, the most common currency of the month is used.
// A rate outage must not hide the list, so the list is then returned without converted amounts.
export async function getMonthlyTransactions(
  userId: string,
  requestedMonth: string | undefined,
  requestedCurrency?: string,
  fetchRates?: FetchRates,
  options: TransactionsOptions = {},
): Promise<MonthlyTransactions> {
  const month = await resolveMonth(userId, requestedMonth);
  const { start, end } = monthBounds(month);
  const rows = await findTransactionsInRange(userId, start, end);
  const currency = requestedCurrency?.toUpperCase() ?? mostCommonCurrency(rows) ?? DEFAULT_CURRENCY;
  const categorized = rows.map((row) => ({ ...row, category: categorize(row) }));

  if (options.convert === false) return withoutConversion(month, currency, categorized);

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
    return withoutConversion(month, currency, categorized);
  }
}
