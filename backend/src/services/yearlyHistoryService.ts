import { findTransactionAmounts, findTransactionYears } from '../db/transactionRepository.js';
import { categorize } from '../domain/categorization/categorize.js';
import { buildYearlyHistory, type YearlyHistory } from '../domain/history/yearlyHistory.js';
import { convertRowsToCurrency } from './convertRows.js';
import type { FetchRates } from './frankfurterClient.js';
import { mostCommonCurrency } from './monthlyComparisonService.js';
import { resolveMonth } from './resolveMonth.js';

export type YearlyHistoryResult = YearlyHistory & {
  year: number;
  years: number[]; // the years with transactions, newest first
  currency: string;
  ratesApproximate: boolean; // true when a day used an older cached rate because the API had none
  unconvertedCount: number; // transactions left out because the rate service does not know their currency
};

const DEFAULT_CURRENCY = 'EUR';

// The twelve months of a year, and the year before it for the comparison, each transaction
// converted with the rate of its own day, like the monthly comparison. Without a year, the year of
// the user's most recent transaction is used.
export async function getYearlyHistory(
  userId: string,
  requestedYear: number | undefined,
  requestedCurrency?: string,
  fetchRates?: FetchRates,
): Promise<YearlyHistoryResult> {
  const year = requestedYear ?? Number((await resolveMonth(userId, undefined)).slice(0, 4));
  const rows = await findTransactionAmounts(userId, `${year - 1}-01-01`, `${year + 1}-01-01`);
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
    year,
    years: await findTransactionYears(userId),
    currency,
    ...buildYearlyHistory(converted, year),
    ratesApproximate: converted.some((c) => c.approximate),
    unconvertedCount,
  };
}
