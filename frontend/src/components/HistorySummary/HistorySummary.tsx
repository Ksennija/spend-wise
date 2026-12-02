import type { YearlyHistory } from "../../api/yearlyHistory";
import { formatMoney } from "../../lib/money";
import StatCard, { type Tone } from "../StatCard/StatCard";
import StatGrid from "../StatGrid/StatGrid";

type HistorySummaryProps = {
  history: YearlyHistory;
  className?: string; // for the page to place the cards, e.g. a gap below them
};

// "↑ 8.4% vs 2025", "↓ 3.0% vs 2025", "no change vs 2025". When the year before has nothing to
// compare with, the line says so instead: "no income in 2025".
function formatYearChange(
  percent: number | null,
  previousYear: number,
  noneWord: string,
): string {
  if (percent === null) return `no ${noneWord} in ${previousYear}`;
  if (percent === 0) return `no change vs ${previousYear}`;
  return `${percent > 0 ? "↑" : "↓"} ${Math.abs(percent).toFixed(1)}% vs ${previousYear}`;
}

// Green for good news, red for bad news. The arrow and the words carry the meaning too.
function tone(
  percent: number | null,
  higherIsBetter: boolean,
): Tone | undefined {
  if (percent === null || percent === 0) return undefined;
  return percent > 0 === higherIsBetter ? "good" : "bad";
}

// The three cards of frontend/design/history.html: income, expenses and what was saved over the
// year, each income and expense compared with the year before.
export default function HistorySummary({
  history,
  className,
}: HistorySummaryProps) {
  const { totals, change, year, currency, savingsRatePercent } = history;
  const previousYear = year - 1;

  let saved = "no income this year";
  if (savingsRatePercent !== null) {
    saved =
      savingsRatePercent < 0
        ? "you spent more than you earned"
        : `${savingsRatePercent}% of your income saved`;
  }
  const netTone: Tone | undefined =
    totals.netCents === 0 ? undefined : totals.netCents > 0 ? "good" : "bad";

  return (
    <StatGrid className={className}>
      <StatCard
        label="Total income"
        value={formatMoney(totals.incomeCents, currency)}
        change={formatYearChange(change.incomePercent, previousYear, "income")}
        changeTone={tone(change.incomePercent, true)}
      />
      <StatCard
        label="Total expenses"
        value={formatMoney(totals.spendingCents, currency)}
        change={formatYearChange(
          change.spendingPercent,
          previousYear,
          "spending",
        )}
        changeTone={tone(change.spendingPercent, false)}
      />
      <StatCard
        label="Net savings"
        value={formatMoney(totals.netCents, currency)}
        change={saved}
        changeTone={netTone}
      />
    </StatGrid>
  );
}
