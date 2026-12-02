import type { MonthHistory } from "../../api/yearlyHistory";
import { formatMoney } from "../../lib/money";
import { formatMonthShort } from "../../lib/months";
import Card from "../Card/Card";
import styles from "./IncomeExpenseChart.module.scss";

type IncomeExpenseChartProps = {
  months: MonthHistory[]; // the twelve months, January first
  currency: string;
  className?: string; // for the page to place the card
};

const HEIGHT = 100; // the drawing is 100 high and 3 wide for each month, then scaled by CSS
const SLOT = 3; // the width of one month: two bars and the space around them
const BAR_WIDTH = 1.1;

// "Income vs. expenses" as in frontend/design/history.html: two bars for each month, income and
// expenses, as high as their amount compared with the largest of all. The drawing has no text, the
// month names are plain text under it, so they keep their size on a phone. The legend names the
// colours in words, and the label of the drawing lists the amounts, so the colours are never the
// only signal.
export default function IncomeExpenseChart({
  months,
  currency,
  className,
}: IncomeExpenseChartProps) {
  const largest = Math.max(
    ...months.flatMap((m) => [m.incomeCents, m.spendingCents]),
    0,
  );

  if (largest === 0) {
    return (
      <Card title="Income vs. expenses" className={className}>
        <p className={styles.note}>No income or spending in this year.</p>
      </Card>
    );
  }

  const description = months
    .filter((m) => m.incomeCents !== 0 || m.spendingCents !== 0)
    .map(
      (m) =>
        `${formatMonthShort(m.month)} income ${formatMoney(m.incomeCents, currency)}, expenses ${formatMoney(m.spendingCents, currency)}`,
    )
    .join("; ");

  function bar(cents: number, x: number, className: string, key: string) {
    const height = (Math.max(cents, 0) / largest) * HEIGHT;
    return (
      <rect
        key={key}
        className={className}
        x={x}
        y={HEIGHT - height}
        width={BAR_WIDTH}
        height={height}
      />
    );
  }

  return (
    <Card
      title="Income vs. expenses"
      className={className}
      aside={
        <ul className={styles.legend}>
          <li>
            <span
              className={`${styles.dot} ${styles.income}`}
              aria-hidden="true"
            />
            Income
          </li>
          <li>
            <span
              className={`${styles.dot} ${styles.expense}`}
              aria-hidden="true"
            />
            Expenses
          </li>
        </ul>
      }
    >
      <p className={styles.sub}>Monthly totals throughout the year</p>
      <svg
        className={styles.chart}
        viewBox={`0 0 ${months.length * SLOT} ${HEIGHT}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`Income and expenses per month: ${description}`}
      >
        {months.map((m, index) => [
          bar(
            m.incomeCents,
            index * SLOT + 0.3,
            styles.income,
            `${m.month}-income`,
          ),
          bar(
            m.spendingCents,
            index * SLOT + 1.6,
            styles.expense,
            `${m.month}-expense`,
          ),
        ])}
      </svg>
      <ul className={styles.labels}>
        {months.map((m) => (
          <li key={m.month}>{formatMonthShort(m.month)}</li>
        ))}
      </ul>
    </Card>
  );
}
