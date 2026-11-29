import styles from './RatesNotice.module.scss';

type RatesNoticeProps = {
  // approximate: some amounts use an older exchange rate. unavailable: the amounts could not be
  // converted at all, so the page has no totals.
  variant?: 'approximate' | 'unavailable';
};

const MESSAGES = {
  approximate: 'Some amounts use an older exchange rate because current rates are unavailable.',
  unavailable:
    'Totals are unavailable right now because exchange rates could not be loaded. Your transactions are all listed below.',
};

// Not role="status": the pages already use that role for "Loading…".
export default function RatesNotice({ variant = 'approximate' }: RatesNoticeProps) {
  return (
    <p role="note" className={styles.notice}>
      {MESSAGES[variant]}
    </p>
  );
}
