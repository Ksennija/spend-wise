import { useId } from "react";
import styles from "./YearSelect.module.scss";

type YearSelectProps = {
  years: number[]; // the years to choose from
  current: number; // the year shown
  onSelect: (year: number) => void;
};

// The year dropdown of frontend/design/history.html: a label and a native select, so the keyboard
// and screen readers work without extra code.
export default function YearSelect({
  years,
  current,
  onSelect,
}: YearSelectProps) {
  const id = useId();

  return (
    <div className={styles.year}>
      <label htmlFor={id} className={styles.label}>
        Year
      </label>
      <select
        id={id}
        className={styles.select}
        value={current}
        onChange={(event) => onSelect(Number(event.target.value))}
      >
        {years.map((year) => (
          <option key={year} value={year}>
            {year}
          </option>
        ))}
      </select>
    </div>
  );
}
