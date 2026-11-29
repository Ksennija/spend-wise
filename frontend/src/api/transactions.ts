import { apiFetch } from './http';
import { toUnconvertedCount } from './unconvertedCount';

export type Transaction = {
  id: string;
  date: string; // YYYY-MM-DD
  counterparty: string;
  details: string;
  amountCents: number; // negative is money out
  currency: string; // the currency the transaction was imported in
  category: string; // category id, e.g. "eating-out"
  // The amount in the currency of the response. Missing or null when the server could not convert.
  convertedAmountCents?: number | null;
};

export type TransactionsResult =
  | {
      ok: true;
      month: string; // YYYY-MM
      currency: string | undefined; // the currency of the converted amounts
      ratesAvailable: boolean; // false: the list is complete but has no converted amounts
      ratesApproximate: boolean; // true: some amounts use an older exchange rate
      // Transactions in a currency the rate service does not know: listed, but not converted.
      unconvertedCount: number;
      transactions: Transaction[];
    }
  | { ok: false; code: string; message: string };

const SERVER_ERROR: TransactionsResult = {
  ok: false,
  code: 'server-error',
  message: 'Something went wrong',
};

function toTransaction(value: unknown): Transaction | null {
  const item = value as Transaction | null;
  if (
    typeof item?.id !== 'string' ||
    typeof item?.date !== 'string' ||
    typeof item?.counterparty !== 'string' ||
    typeof item?.details !== 'string' ||
    typeof item?.amountCents !== 'number' ||
    typeof item?.currency !== 'string' ||
    typeof item?.category !== 'string'
  ) {
    return null;
  }
  return {
    id: item.id,
    date: item.date,
    counterparty: item.counterparty,
    details: item.details,
    amountCents: item.amountCents,
    currency: item.currency,
    category: item.category,
    convertedAmountCents: typeof item.convertedAmountCents === 'number' ? item.convertedAmountCents : null,
  };
}

// Without a month the server reports the month of the user's most recent transaction. Without a
// currency it converts the amounts into the most common currency of the month.
// An answer without the converted-amount fields still works: it counts as "no converted amounts".
// convert: false asks for the rows only, with no converted amounts and no exchange rate lookup. For a
// page that only shows the rows, such as the newest transactions on the Overview, which then cannot
// be affected by a rate outage or a currency the rate service does not know.
export async function getTransactions(
  month?: string,
  currency?: string,
  options: { convert?: boolean } = {},
): Promise<TransactionsResult> {
  try {
    const params = new URLSearchParams();
    if (month) params.set('month', month);
    if (currency) params.set('currency', currency);
    if (options.convert === false) params.set('convert', 'false');
    const query = params.toString();
    const res = await apiFetch(query ? `/api/transactions?${query}` : '/api/transactions');
    const body = await res.json();

    if (res.ok) {
      if (typeof body?.month !== 'string' || !Array.isArray(body?.transactions)) return SERVER_ERROR;
      const transactions = body.transactions.map(toTransaction);
      if (transactions.some((t: Transaction | null) => t === null)) return SERVER_ERROR;
      return {
        ok: true,
        month: body.month,
        currency: typeof body.currency === 'string' ? body.currency : undefined,
        ratesAvailable: body.ratesAvailable === true,
        ratesApproximate: body.ratesApproximate === true,
        unconvertedCount: toUnconvertedCount(body.unconvertedCount),
        transactions,
      };
    }

    if (typeof body?.code !== 'string' || typeof body?.message !== 'string') {
      return SERVER_ERROR;
    }
    return { ok: false, code: body.code, message: body.message };
  } catch {
    return SERVER_ERROR;
  }
}
