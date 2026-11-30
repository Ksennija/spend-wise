import type { CategorySpending } from "../../api/comparison";
import { categoryLabel } from "../../lib/categories";
import Card from "../Card/Card";
import styles from "./CategoryBars.module.scss";

type CategoryBarsProps = {
  categories: CategorySpending[]; // largest first
  className?: string; // for the page to place the card, e.g. a gap below it
};

const SHOWN = 4; // the design shows four categories and the rest as "Other"

type Bar = { id: string; label: string; percent: number };

// The four largest named categories, and everything else, with the category "other", as one
// "Other" bar at the end. Without any of those there is no "Other" bar.
function toBars(categories: CategorySpending[]): Bar[] {
  const named = categories.filter((c) => c.category !== "other");
  const bars: Bar[] = named.slice(0, SHOWN).map((c) => ({
    id: c.category,
    label: categoryLabel(c.category),
    percent: c.percent,
  }));
  const rest = [
    ...named.slice(SHOWN),
    ...categories.filter((c) => c.category === "other"),
  ];
  if (rest.length > 0) {
    const percent = rest.reduce((sum, c) => sum + c.percent, 0);
    bars.push({ id: "other", label: "Other", percent });
  }
  return bars;
}

// "Where your money goes" as in frontend/design/insights.html: a bar per category with its share of
// the month's spending. The share is also written as text, so the bar is never the only signal.
export default function CategoryBars({
  categories,
  className,
}: CategoryBarsProps) {
  const bars = toBars(categories);

  return (
    <Card title="Where your money goes" className={className}>
      {bars.length === 0 ? (
        <p className={styles.empty}>No spending this month.</p>
      ) : (
        <ul className={styles.list}>
          {bars.map((bar) => (
            <li key={bar.id} className={styles.item}>
              <div className={styles.row}>
                <span className={styles.label}>{bar.label}</span>
                <span className={styles.label}>{Math.round(bar.percent)}%</span>
              </div>
              <progress
                className={styles.bar}
                value={bar.percent}
                max={100}
                aria-label={`${bar.label}, share of spending`}
              />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
