import { useEffect, useState } from "react";
import {
  getMonthlySpending,
  type MonthSpending,
} from "../../api/monthlySpending";
import { formatMoney } from "../../lib/money";
import { formatMonthShort } from "../../lib/months";
import Card from "../Card/Card";
import styles from "./MonthlyChart.module.scss";

type MonthlyChartProps = {
  month: string; // YYYY-MM, the last month of the chart
  currency: string;
  className?: string; // for the page to place the card
};

type View =
  | { status: "loading" }
  | { status: "ready"; months: MonthSpending[] }
  | { status: "error" };

const HEIGHT = 100; // the drawing is 100 high and as wide as it has months, then scaled by CSS

// "Monthly spending" as in frontend/design/insights.html: a column for each of the last six
// months, the month of the page in the dark colour. The drawing has no text, the month names are
// plain text under it, so they keep their size on a phone. A failed request leaves the rest of the
// page alone.
export default function MonthlyChart({
  month,
  currency,
  className,
}: MonthlyChartProps) {
  // The answer is kept with the request it belongs to, so a new month or currency shows nothing
  // until its own answer arrives.
  const request = `${month}:${currency}`;
  const [answer, setAnswer] = useState<{ request: string; view: View } | null>(
    null
  );
  const view: View =
    answer?.request === request ? answer.view : { status: "loading" };

  useEffect(() => {
    let cancelled = false;
    getMonthlySpending(month, currency).then((result) => {
      if (cancelled) return;
      setAnswer({
        request,
        view: result.ok
          ? { status: "ready", months: result.monthlySpending.months }
          : { status: "error" },
      });
    });
    return () => {
      cancelled = true;
    };
  }, [month, currency, request]);

  if (view.status === "loading") return null;

  if (view.status === "error") {
    return (
      <Card title="Monthly spending" className={className}>
        <p className={styles.note}>The monthly chart could not be loaded.</p>
      </Card>
    );
  }

  const { months } = view;
  const largest = Math.max(...months.map((m) => m.spendingCents), 0);

  if (largest === 0) {
    return (
      <Card title="Monthly spending" className={className}>
        <p className={styles.note}>No spending in these months.</p>
      </Card>
    );
  }

  const description = months
    .map(
      (m) => `${formatMonthShort(m.month)} ${formatMoney(m.spendingCents, currency)}`
    )
    .join(", ");

  return (
    <Card title="Monthly spending" className={className}>
      <svg
        className={styles.chart}
        viewBox={`0 0 ${months.length} ${HEIGHT}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`Spending per month: ${description}`}
      >
        {months.map((m, index) => {
          const height = (Math.max(m.spendingCents, 0) / largest) * HEIGHT;
          const isLast = index === months.length - 1;
          return (
            <rect
              key={m.month}
              className={isLast ? styles.current : styles.past}
              x={index + 0.15}
              y={HEIGHT - height}
              width={0.7}
              height={height}
            />
          );
        })}
      </svg>
      <ul className={styles.labels}>
        {months.map((m) => (
          <li key={m.month}>{formatMonthShort(m.month)}</li>
        ))}
      </ul>
    </Card>
  );
}
