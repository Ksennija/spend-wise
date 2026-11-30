import { useEffect, useState } from "react";
import { getComparison, type Comparison } from "../../api/comparison";
import { changeTone, formatChange, isEmpty } from "../../lib/comparisonFormat";
import { categoryLabel } from "../../lib/categories";
import { formatMoney } from "../../lib/money";
import { formatMonthName } from "../../lib/months";
import CategoryBars from "../CategoryBars/CategoryBars";
import Message from "../Message/Message";
import MonthlyChart from "../MonthlyChart/MonthlyChart";
import StatCard from "../StatCard/StatCard";
import StatGrid from "../StatGrid/StatGrid";
import styles from "./InsightsSummary.module.scss";

type InsightsSummaryProps = {
  month: string; // YYYY-MM, the month the page shows
  currency: string; // the currency the page shows
};

type View =
  | { status: "loading" }
  | { status: "ready"; comparison: Comparison }
  | { status: "error" };

// "+8.4%", "-3.0%", "0.0%". A dash when the previous month had no spending to compare with.
function formatPercent(percent: number | null): string {
  if (percent === null) return "—";
  return `${percent > 0 ? "+" : ""}${percent.toFixed(1)}%`;
}

// The summary cards, the monthly chart and "Where your money goes" of frontend/design/insights.html.
// The cards and the bars come from the comparison endpoint, so they share one request. The chart
// asks for its own months.
// They show whole months, while the list of category changes compares the same days of last
// month, so a month in progress can look different here. A failed request leaves the rest of
// the page alone.
export default function InsightsSummary({
  month,
  currency,
}: InsightsSummaryProps) {
  // The answer is kept with the request it belongs to, so a new month or currency shows nothing
  // until its own answer arrives.
  const request = `${month}:${currency}`;
  const [answer, setAnswer] = useState<{ request: string; view: View } | null>(
    null,
  );
  const view: View =
    answer?.request === request ? answer.view : { status: "loading" };

  useEffect(() => {
    let cancelled = false;
    getComparison(month, currency).then((result) => {
      if (cancelled) return;
      setAnswer({
        request,
        view: result.ok
          ? { status: "ready", comparison: result.comparison }
          : { status: "error" },
      });
    });
    return () => {
      cancelled = true;
    };
  }, [month, currency, request]);

  if (view.status === "loading") return null;
  if (view.status === "error") {
    return <Message>The summary for this month could not be loaded.</Message>;
  }

  const { comparison } = view;
  const previousName = formatMonthName(comparison.previousMonth);
  const spendingChange = comparison.change.spendingCents;
  const tone = changeTone(spendingChange, comparison, false);
  const noPrevious = comparison.change.spendingPercent === null;

  let moreOrLess = formatChange(spendingChange, comparison);
  if (!isEmpty(comparison.previous) && spendingChange !== 0) {
    moreOrLess = `${formatMoney(
      Math.abs(spendingChange),
      comparison.currency,
    )} ${spendingChange > 0 ? "more" : "less"}`;
  }

  // The card stays when there is no spending, so the row keeps the three cards of the design.
  const { largestCategory } = comparison;

  return (
    <>
      <StatGrid>
        <StatCard
          label="Spent this month"
          value={formatMoney(
            comparison.current.spendingCents,
            comparison.currency,
          )}
          change={formatChange(spendingChange, comparison)}
          changeTone={tone}
        />
        <StatCard
          label={`Change vs. ${previousName}`}
          value={formatPercent(comparison.change.spendingPercent)}
          valueTone={noPrevious ? undefined : tone}
          change={moreOrLess}
        />
        <StatCard
          label="Largest category"
          value={
            largestCategory ? categoryLabel(largestCategory.category) : "—"
          }
          change={
            largestCategory
              ? `${formatMoney(
                  largestCategory.spendingCents,
                  comparison.currency,
                )} · ${largestCategory.percent.toFixed(0)}% of spending`
              : "no spending this month"
          }
        />
      </StatGrid>
      <div className={styles.pair}>
        <MonthlyChart month={comparison.month} currency={comparison.currency} />
        <CategoryBars categories={comparison.categories} />
      </div>
    </>
  );
}
