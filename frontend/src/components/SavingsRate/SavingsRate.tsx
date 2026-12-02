import { formatMonthName } from "../../lib/months";
import Card from "../Card/Card";
import styles from "./SavingsRate.module.scss";

// There is no setting for it yet, so the target is the same for everyone.
export const TARGET_PERCENT = 25;
// The bar is full at twice the target, as in frontend/design/history.html.
const FULL_BAR_PERCENT = TARGET_PERCENT * 2;

type SavingsRateProps = {
  ratePercent: number | null; // whole percent of the year's income that is kept; null without income
  bestMonth: { month: string; savingsRatePercent: number } | null;
  className?: string; // for the page to place the card
};

function points(count: number): string {
  return `${count} percentage ${count === 1 ? "point" : "points"}`;
}

function targetMessage(rate: number | null): string {
  if (rate === null) return "No income to work out a savings rate.";
  if (rate === TARGET_PERCENT) return "Right on your target. Great work!";
  if (rate > TARGET_PERCENT) {
    return `${points(rate - TARGET_PERCENT)} above your target. Great work!`;
  }
  return `${points(TARGET_PERCENT - rate)} below your target.`;
}

// "Savings rate" as in frontend/design/history.html: the share of the income kept over the year, a
// bar against the target, and the month in which the most was kept. The numbers and the message are
// also written as text, so the bar is never the only signal.
export default function SavingsRate({
  ratePercent,
  bestMonth,
  className,
}: SavingsRateProps) {
  const barValue = Math.min(
    Math.max(((ratePercent ?? 0) / FULL_BAR_PERCENT) * 100, 0),
    100,
  );

  return (
    <Card title="Savings rate" className={className}>
      <p className={styles.sub}>Your share of income kept</p>
      <p className={styles.rate}>
        {ratePercent === null ? "—" : `${ratePercent}%`}
      </p>
      <p className={styles.sub}>Annual average</p>
      <div className={styles.target}>
        <p className={styles.targetRow}>
          <span>Target savings rate</span>
          <strong>{TARGET_PERCENT}%</strong>
        </p>
        <progress
          className={styles.bar}
          value={barValue}
          max={100}
          aria-label="Savings rate against the target"
        />
        <p className={styles.message}>{targetMessage(ratePercent)}</p>
      </div>
      <p className={styles.sub}>Best savings month</p>
      <p className={styles.best}>
        {bestMonth
          ? `${formatMonthName(bestMonth.month)} · ${bestMonth.savingsRatePercent}%`
          : "—"}
      </p>
    </Card>
  );
}
