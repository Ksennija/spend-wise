import type { CategoryChange } from '../../api/categoryChanges';
import { categoryLabel } from '../../lib/categories';
import { formatWholeMoney } from '../../lib/money';
import Card from '../Card/Card';
import styles from './CategoryChanges.module.scss';

type Props = {
  changes: CategoryChange[]; // already ranked by size, largest first
  currency: string;
};

// The amounts are in whole units. The sign is in the arrow, so the amount is always positive.
export default function CategoryChanges({ changes, currency }: Props) {
  return (
    <Card title={`🔎 ${changes.length} ${changes.length === 1 ? 'thing' : 'things'} changed this month`}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Category</th>
            <th className={styles.change}>Change</th>
          </tr>
        </thead>
        <tbody>
          {changes.map((change) => (
            <tr key={change.category}>
              <td className={styles.category}>{categoryLabel(change.category)}</td>
              <td className={`${styles.change} ${change.direction === 'up' ? styles.up : styles.down}`}>
                {change.direction === 'up' ? (
                  <span role="img" aria-label="Increase">
                    ↑
                  </span>
                ) : (
                  <span role="img" aria-label="Decrease">
                    ↓
                  </span>
                )}{' '}
                {formatWholeMoney(change.amountCents, currency)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
