import { apiFetch } from "./http";
import { toUnconvertedCount } from "./unconvertedCount";

export type Totals = {
  incomeCents: number;
  spendingCents: number;
  netCents: number;
};
export type MonthHistory = Totals & { month: string }; // month is YYYY-MM

export type YearlyHistory = {
  year: number;
  years: number[]; // the years with transactions, newest first
  currency: string;
  months: MonthHistory[]; // January first, always twelve
  totals: Totals;
  previousTotals: Totals; // the year before
  // How much the totals moved vs the year before, rounded to one decimal by the server (8.4 means
  // 8.4%). Null when the year before had nothing to compare with.
  change: { incomePercent: number | null; spendingPercent: number | null };
  savingsRatePercent: number | null; // whole percent of the income that is kept; null without income
  bestMonth: { month: string; savingsRatePercent: number } | null;
  ratesApproximate: boolean; // some amounts use an older exchange rate
  unconvertedCount: number; // transactions left out because their currency cannot be converted
};

export type YearlyHistoryResult =
  | { ok: true; history: YearlyHistory }
  | { ok: false; code: string; message: string };

const SERVER_ERROR: YearlyHistoryResult = {
  ok: false,
  code: "server-error",
  message: "Something went wrong",
};

function toTotals(value: unknown): Totals | null {
  const totals = value as Totals | null;
  if (
    typeof totals?.incomeCents !== "number" ||
    typeof totals?.spendingCents !== "number" ||
    typeof totals?.netCents !== "number"
  ) {
    return null;
  }
  return {
    incomeCents: totals.incomeCents,
    spendingCents: totals.spendingCents,
    netCents: totals.netCents,
  };
}

function toMonths(value: unknown): MonthHistory[] | null {
  if (!Array.isArray(value)) return null;
  const months: MonthHistory[] = [];
  for (const item of value) {
    const totals = toTotals(item);
    const month = (item as MonthHistory | null)?.month;
    if (!totals || typeof month !== "string") return null;
    months.push({ month, ...totals });
  }
  return months;
}

function toYears(value: unknown): number[] | null {
  if (!Array.isArray(value) || !value.every((year) => Number.isInteger(year)))
    return null;
  return value as number[];
}

function toPercent(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function toBestMonth(value: unknown): YearlyHistory["bestMonth"] {
  const best = value as {
    month?: unknown;
    savingsRatePercent?: unknown;
  } | null;
  if (
    typeof best?.month !== "string" ||
    typeof best?.savingsRatePercent !== "number"
  )
    return null;
  return { month: best.month, savingsRatePercent: best.savingsRatePercent };
}

// One calendar year: the twelve months, the totals with the change against the year before, the
// savings rate and the best month. Without a year the server uses the year of the user's most
// recent transaction, and without a currency the most common one.
export async function getYearlyHistory(
  year?: number,
  currency?: string,
): Promise<YearlyHistoryResult> {
  try {
    const params = new URLSearchParams();
    if (year !== undefined) params.set("year", String(year));
    if (currency) params.set("currency", currency);
    const query = params.toString();
    const res = await apiFetch(
      query ? `/api/yearly-history?${query}` : "/api/yearly-history",
    );
    const body = await res.json();

    if (res.ok) {
      const months = toMonths(body?.months);
      const years = toYears(body?.years);
      const totals = toTotals(body?.totals);
      const previousTotals = toTotals(body?.previousTotals);
      if (
        !Number.isInteger(body?.year) ||
        typeof body?.currency !== "string" ||
        !months ||
        !years ||
        !totals ||
        !previousTotals
      ) {
        return SERVER_ERROR;
      }
      return {
        ok: true,
        history: {
          year: body.year,
          years,
          currency: body.currency,
          months,
          totals,
          previousTotals,
          change: {
            incomePercent: toPercent(body.change?.incomePercent),
            spendingPercent: toPercent(body.change?.spendingPercent),
          },
          savingsRatePercent: toPercent(body.savingsRatePercent),
          bestMonth: toBestMonth(body.bestMonth),
          ratesApproximate: body.ratesApproximate === true,
          unconvertedCount: toUnconvertedCount(body.unconvertedCount),
        },
      };
    }

    if (typeof body?.code !== "string" || typeof body?.message !== "string") {
      return SERVER_ERROR;
    }
    return { ok: false, code: body.code, message: body.message };
  } catch {
    return SERVER_ERROR;
  }
}
