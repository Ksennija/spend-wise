import type { Transaction } from "../../api/transactions";
import { categoryLabel } from "../../lib/categories";
import { formatDate } from "../../lib/dates";
import { formatSignedMoney } from "../../lib/money";
import styles from "./TransactionList.module.scss";

type TransactionListProps = { transactions: Transaction[] };

// One row per transaction, as in frontend/design/transactions.html and the recent transactions
// of frontend/design/overview.html: who, "Category · date" and the amount. There is no icon yet;
// the row has room for one in front of the details. A transaction keeps the currency it was
// imported in: money out gets a minus, money in a plus.
export default function TransactionList({ transactions }: TransactionListProps) {
  return (
    <ul className={styles.list}>
      {transactions.map((transaction) => (
        <li key={transaction.id} className={styles.item}>
          <div className={styles.details}>
            <strong>{transaction.counterparty}</strong>
            <span className={styles.meta}>
              {categoryLabel(transaction.category)} · {formatDate(transaction.date)}
            </span>
          </div>
          <strong className={transaction.amountCents > 0 ? styles.income : undefined}>
            {formatSignedMoney(transaction.amountCents, transaction.currency)}
          </strong>
        </li>
      ))}
    </ul>
  );
}
