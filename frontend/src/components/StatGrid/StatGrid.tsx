import type { ReactNode } from "react";
import styles from "./StatGrid.module.scss";

type StatGridProps = {
  children: ReactNode; // the summary cards
  className?: string; // for the page to place the grid, e.g. a gap below it
};

// The row of summary cards, as in frontend/design/overview.html and transactions.html: three
// across, two on a tablet and one on a phone.
export default function StatGrid({ children, className }: StatGridProps) {
  const classes = [styles.grid, className].filter(Boolean).join(" ");

  return <div className={classes}>{children}</div>;
}
