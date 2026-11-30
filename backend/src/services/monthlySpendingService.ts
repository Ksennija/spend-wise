import { findTransactionAmounts } from '../db/transactionRepository.js';
import { categorize } from '../domain/categorization/categorize.js';
import { monthBounds } from '../domain/comparison/compareMonths.js';
import { monthsEndingAt, spendingByMonth, type MonthlySpending } from '../domain/comparison/monthlySpending.js';
import { convertRowsToCurrency } from './convertRows.js';
import type { FetchRates } from './frankfurterClient.js';
import { mostCommonCurrency } from './monthlyComparisonService.js';
import { resolveMonth } from './resolveMonth.js';

export type MonthlySpendingResult = {
  month: string; // the last of the months
  currency: string;
  months: MonthlySpending[]; // oldest first
  ratesApproximate: boolean; // true when a day used an older cached rate because the API had none
  unconvertedCount: number; // transactions left out because the rate service does not know their currency
};

const DEFAULT_CURRENCY = 'EUR';
export const MONTH_COUNT = 6;

// The spending of the six months that end with the month, each transaction converted with the rate
// of its own day, like the monthly comparison.
export async function getMonthlySpending(
  userId: string,
  requestedMonth: string | undefined,
  requestedCurrency?: string,
  fetchRates?: FetchRates,
): Promise<MonthlySpendingResult> {
  const month = await resolveMonth(userId, requestedMonth);
  const months = monthsEndingAt(month, MONTH_COUNT);
  const rows = await findTransactionAmounts(userId, monthBounds(months[0]).start, monthBounds(month).end);
  const currency = requestedCurrency?.toUpperCase() ?? mostCommonCurrency(rows) ?? DEFAULT_CURRENCY;

  const results = await convertRowsToCurrency(rows, currency, fetchRates);
  const unconvertedCount = results.filter((result) => result.amountCents === null).length;
  const converted = results.flatMap(({ row, amountCents, approximate }) =>
    amountCents === null
      ? []
      : [
          {
            month: row.date.slice(0, 7),
            amountCents,
            approximate,
            isRefund: row.amountCents > 0 && categorize(row) !== 'income',
          },
        ],
  );

  return {
    month,
    currency,
    months: spendingByMonth(converted, months),
    ratesApproximate: converted.some((c) => c.approximate),
    unconvertedCount,
  };
}
