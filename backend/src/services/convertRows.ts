import { convertAmountCents } from '../domain/currency/convertAmount.js';
import { getRatesWithFallback } from './currencyConversionService.js';
import type { FetchRates } from './frankfurterClient.js';

type Convertible = { date: string; amountCents: number; currency: string };

export type ConvertedRow<T> = {
  row: T; // the row as it came in
  amountCents: number; // its amount in the target currency
  approximate: boolean; // true when the rate of its day is an older cached one
};

// Converts every row into the target currency with the rate of the row's own day, so a month's
// totals do not shift when rates move later. Each foreign currency needs at most one API request,
// and none once its rates are cached. The result is in the same order as the rows.
export async function convertRowsToCurrency<T extends Convertible>(
  rows: T[],
  target: string,
  fetchRates?: FetchRates,
): Promise<ConvertedRow<T>[]> {
  const rowsByCurrency = new Map<string, T[]>();
  for (const row of rows) {
    const group = rowsByCurrency.get(row.currency);
    if (group) group.push(row);
    else rowsByCurrency.set(row.currency, [row]);
  }

  const convertedByRow = new Map<T, ConvertedRow<T>>();
  await Promise.all(
    [...rowsByCurrency.entries()].map(async ([from, group]) => {
      const { rates, approximateDays } = await getRatesWithFallback(
        from,
        target,
        group.map((row) => row.date),
        fetchRates,
      );
      for (const row of group) {
        convertedByRow.set(row, {
          row,
          amountCents: convertAmountCents(row.amountCents, rates.get(row.date)!),
          approximate: approximateDays.has(row.date),
        });
      }
    }),
  );

  return rows.map((row) => convertedByRow.get(row)!);
}
