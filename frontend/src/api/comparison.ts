import { apiFetch } from './http';
import { toUnconvertedCount } from './unconvertedCount';

export type Totals = { spendingCents: number; incomeCents: number; netCents: number };

// The percent is how much the value moved vs the previous month, rounded to one decimal by the
// server (8.4 means 8.4%). It is null when the previous month had nothing to compare with.
export type Change = Totals & {
  spendingPercent: number | null;
  incomePercent: number | null;
};

// The category with the most spending in the month and its share of all spending (8.4 means 8.4%).
export type CategorySpending = { category: string; spendingCents: number; percent: number };

export type Comparison = {
  month: string; // YYYY-MM
  previousMonth: string; // YYYY-MM
  currency: string;
  current: Totals;
  previous: Totals;
  change: Change; // current minus previous
  largestCategory: CategorySpending | null; // null when the month has no spending
  categories: CategorySpending[]; // every category with spending, largest first; empty without spending
  ratesApproximate: boolean; // some amounts use an older exchange rate
  unconvertedCount: number; // transactions left out because their currency cannot be converted
};

export type ComparisonResult =
  | { ok: true; comparison: Comparison }
  | { ok: false; code: string; message: string };

const SERVER_ERROR: ComparisonResult = {
  ok: false,
  code: 'server-error',
  message: 'Something went wrong',
};

function toTotals(value: unknown): Totals | null {
  const totals = value as Totals | null;
  if (
    typeof totals?.spendingCents !== 'number' ||
    typeof totals?.incomeCents !== 'number' ||
    typeof totals?.netCents !== 'number'
  ) {
    return null;
  }
  return { spendingCents: totals.spendingCents, incomeCents: totals.incomeCents, netCents: totals.netCents };
}

function toPercent(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function toCategorySpending(value: unknown): CategorySpending | null {
  const largest = value as CategorySpending | null;
  if (
    typeof largest?.category !== 'string' ||
    typeof largest?.spendingCents !== 'number' ||
    typeof largest?.percent !== 'number'
  ) {
    return null;
  }
  return { category: largest.category, spendingCents: largest.spendingCents, percent: largest.percent };
}

function toCategories(value: unknown): CategorySpending[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const category = toCategorySpending(item);
    return category ? [category] : [];
  });
}

function toChange(value: unknown): Change | null {
  const totals = toTotals(value);
  if (!totals) return null;
  const change = value as { spendingPercent?: unknown; incomePercent?: unknown };
  return {
    ...totals,
    spendingPercent: toPercent(change.spendingPercent),
    incomePercent: toPercent(change.incomePercent),
  };
}

// Without a month the server reports the month of the user's most recent transaction. Without a
// currency it converts into the most common currency of the user's transactions.
export async function getComparison(month?: string, currency?: string): Promise<ComparisonResult> {
  try {
    const params = new URLSearchParams();
    if (month) params.set('month', month);
    if (currency) params.set('currency', currency);
    const query = params.toString();
    const res = await apiFetch(query ? `/api/comparison?${query}` : '/api/comparison');
    const body = await res.json();

    if (res.ok) {
      const current = toTotals(body?.current);
      const previous = toTotals(body?.previous);
      const change = toChange(body?.change);
      if (
        typeof body?.month !== 'string' ||
        typeof body?.previousMonth !== 'string' ||
        typeof body?.currency !== 'string' ||
        !current ||
        !previous ||
        !change
      ) {
        return SERVER_ERROR;
      }
      return {
        ok: true,
        comparison: {
          month: body.month,
          previousMonth: body.previousMonth,
          currency: body.currency,
          current,
          previous,
          change,
          largestCategory: toCategorySpending(body.largestCategory),
          categories: toCategories(body.categories),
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
