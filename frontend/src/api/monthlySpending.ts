import { apiFetch } from './http';
import { toUnconvertedCount } from './unconvertedCount';

export type MonthSpending = { month: string; spendingCents: number }; // month is YYYY-MM

export type MonthlySpending = {
  month: string; // YYYY-MM, the last of the months
  currency: string;
  months: MonthSpending[]; // oldest first
  ratesApproximate: boolean; // some amounts use an older exchange rate
  unconvertedCount: number; // transactions left out because their currency cannot be converted
};

export type MonthlySpendingResult =
  | { ok: true; monthlySpending: MonthlySpending }
  | { ok: false; code: string; message: string };

const SERVER_ERROR: MonthlySpendingResult = {
  ok: false,
  code: 'server-error',
  message: 'Something went wrong',
};

function toMonths(value: unknown): MonthSpending[] | null {
  if (!Array.isArray(value)) return null;
  const months: MonthSpending[] = [];
  for (const item of value) {
    const entry = item as MonthSpending | null;
    if (typeof entry?.month !== 'string' || typeof entry?.spendingCents !== 'number') return null;
    months.push({ month: entry.month, spendingCents: entry.spendingCents });
  }
  return months;
}

// The spending of the six months that end with the given one. Without a month the server uses the
// month of the user's most recent transaction, and without a currency the most common one.
export async function getMonthlySpending(month?: string, currency?: string): Promise<MonthlySpendingResult> {
  try {
    const params = new URLSearchParams();
    if (month) params.set('month', month);
    if (currency) params.set('currency', currency);
    const query = params.toString();
    const res = await apiFetch(query ? `/api/monthly-spending?${query}` : '/api/monthly-spending');
    const body = await res.json();

    if (res.ok) {
      const months = toMonths(body?.months);
      if (typeof body?.month !== 'string' || typeof body?.currency !== 'string' || !months) {
        return SERVER_ERROR;
      }
      return {
        ok: true,
        monthlySpending: {
          month: body.month,
          currency: body.currency,
          months,
          ratesApproximate: body.ratesApproximate === true,
          unconvertedCount: toUnconvertedCount(body.unconvertedCount),
        },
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
