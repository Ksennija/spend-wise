import type { ReactNode } from "react";
import styles from "./Pill.module.scss";

type PillProps = {
  children: ReactNode;
};

// A small rounded label in soft green, as in the designs, for a short fact next to a title, such
// as the month a page is about. It is plain text, not a control.
export default function Pill({ children }: PillProps) {
  return <span className={styles.pill}>{children}</span>;
}
