import { convertAmountCents } from '../domain/currency/convertAmount.js';
import { getRatesWithFallback } from './currencyConversionService.js';
import { fetchRatesFromFrankfurter, InvalidCurrencyError, type FetchRates } from './frankfurterClient.js';

type Convertible = { date: string; amountCents: number; currency: string };

export type ConvertedRow<T> = {
  row: T; // the row as it came in
  // Its amount in the target currency. Null when the rate service does not know the row's own
  // currency, so the row cannot be converted. The rows of other currencies are not affected.
  amountCents: number | null;
  approximate: boolean; // true when the rate of its day is an older cached one
};

// A currency that always exists, to ask the rate service about the target currency alone.
const KNOWN_CURRENCY = 'EUR';

// The rate service says "unknown currency" for a pair without saying which of the two it means.
// This asks about the target currency alone: true when the service knows it.
async function targetIsKnown(target: string, date: string, fetchRates: FetchRates): Promise<boolean> {
  if (target === KNOWN_CURRENCY) return true;
  try {
    await fetchRates(target, KNOWN_CURRENCY, date, date);
    return true;
  } catch (error) {
    if (error instanceof InvalidCurrencyError) return false;
    throw error; // the rate service is down: that is not an answer about the currency
  }
}

// Converts every row into the target currency with the rate of the row's own day, so a month's
// totals do not shift when rates move later. Each foreign currency needs at most one API request,
// and none once its rates are cached. The result is in the same order as the rows.
//
// A row whose own currency the rate service does not know (a stored typo such as "EUX") comes back
// with a null amount and the other rows are converted as usual. When it is the target currency
// that the service does not know, nothing can be converted and the error is raised, so the caller
// can tell its user. Finding out which of the two it is costs one more request, and only when a
// currency failed.
export async function convertRowsToCurrency<T extends Convertible>(
  rows: T[],
  target: string,
  fetchRates: FetchRates = fetchRatesFromFrankfurter,
): Promise<ConvertedRow<T>[]> {
  const rowsByCurrency = new Map<string, T[]>();
  for (const row of rows) {
    const group = rowsByCurrency.get(row.currency);
    if (group) group.push(row);
    else rowsByCurrency.set(row.currency, [row]);
  }

  // Asked at most once, however many currencies fail.
  let targetKnown: Promise<boolean> | undefined;

  const convertedByRow = new Map<T, ConvertedRow<T>>();
  await Promise.all(
    [...rowsByCurrency.entries()].map(async ([from, group]) => {
      let rates: Map<string, number>;
      let approximateDays: Set<string>;
      try {
        ({ rates, approximateDays } = await getRatesWithFallback(
          from,
          target,
          group.map((row) => row.date),
          fetchRates,
        ));
      } catch (error) {
        if (!(error instanceof InvalidCurrencyError)) throw error;
        targetKnown ??= targetIsKnown(target, group[0]!.date, fetchRates);
        if (!(await targetKnown)) throw error; // the target is the unknown one
        for (const row of group) {
          convertedByRow.set(row, { row, amountCents: null, approximate: false });
        }
        return;
      }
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
