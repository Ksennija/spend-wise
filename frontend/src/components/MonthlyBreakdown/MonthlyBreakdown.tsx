import { Link } from "react-router-dom";
import type { MonthHistory } from "../../api/yearlyHistory";
import { formatWholeMoney } from "../../lib/money";
import { formatMonthName } from "../../lib/months";
import Card from "../Card/Card";
import Pill from "../Pill/Pill";
import styles from "./MonthlyBreakdown.module.scss";

type MonthlyBreakdownProps = {
  months: MonthHistory[]; // the twelve months, January first
  currency: string;
  className?: string; // for the page to place the card
};

// The share of the month's income that was kept, as a whole percent. Null without income.
function savingsRate(month: MonthHistory): number | null {
  if (month.incomeCents <= 0) return null;
  return Math.round((month.netCents / month.incomeCents) * 100) + 0; // + 0 turns -0 into 0
}

// "Monthly breakdown" as in frontend/design/history.html: a row for each month that has income or
// spending, with what was saved and the savings rate. A month without any is left out. Saved is
// green above zero and red below it, and a loss has its minus sign, so the colour is never the only
// signal. The table scrolls sideways on a narrow screen instead of squeezing its columns.
export default function MonthlyBreakdown({
  months,
  currency,
  className,
}: MonthlyBreakdownProps) {
  const rows = months.filter(
    (m) => m.incomeCents !== 0 || m.spendingCents !== 0,
  );

  return (
    <Card title="Monthly breakdown" className={className}>
      <p className={styles.sub}>A closer look at each month&apos;s activity</p>
      {rows.length === 0 ? (
        <p className={styles.note}>No income or spending in this year.</p>
      ) : (
        <div
          className={styles.wrap}
          role="group"
          aria-label="Monthly breakdown table, scrolls sideways"
          tabIndex={0}
        >
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Month</th>
                <th scope="col" className={styles.money}>
                  Income
                </th>
                <th scope="col" className={styles.money}>
                  Expenses
                </th>
                <th scope="col" className={styles.money}>
                  Saved
                </th>
                <th scope="col" className={styles.money}>
                  Savings rate
                </th>
                <th scope="col">
                  <span className={styles.hidden}>Transactions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => {
                const rate = savingsRate(m);
                const name = formatMonthName(m.month);
                return (
                  <tr key={m.month}>
                    <th scope="row" className={styles.month}>
                      {name}
                    </th>
                    <td className={styles.money}>
                      {formatWholeMoney(m.incomeCents, currency)}
                    </td>
                    <td className={styles.money}>
                      {formatWholeMoney(m.spendingCents, currency)}
                    </td>
                    <td
                      className={`${styles.money} ${styles.saved} ${
                        m.netCents < 0
                          ? styles.bad
                          : m.netCents > 0
                            ? styles.good
                            : ""
                      }`}
                    >
                      {formatWholeMoney(m.netCents, currency)}
                    </td>
                    <td className={styles.money}>
                      {rate === null ? (
                        "—"
                      ) : rate < 0 ? (
                        <span className={styles.bad}>{rate}%</span>
                      ) : (
                        <Pill>{rate}%</Pill>
                      )}
                    </td>
                    <td className={styles.link}>
                      <Link
                        to="/transactions"
                        aria-label={`View transactions for ${name}`}
                      >
                        View transactions ↗
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
