import styles from './RatesNotice.module.scss';

// approximate: some amounts use an older exchange rate. unavailable: the amounts could not be
// converted at all, so the page has no totals. unconverted: some transactions are in a currency
// that cannot be converted, so they are left out of the figures; `count` says how many.
type RatesNoticeProps =
  | { variant?: 'approximate' | 'unavailable' }
  | { variant: 'unconverted'; count: number };

const MESSAGES = {
  approximate: 'Some amounts use an older exchange rate because current rates are unavailable.',
  unavailable:
    'Totals are unavailable right now because exchange rates could not be loaded. Your transactions are all listed below.',
};

function unconvertedMessage(count: number): string {
  return count === 1
    ? "1 transaction in a currency we can't convert is not included."
    : `${count} transactions in currencies we can't convert are not included.`;
}

// Not role="status": the pages already use that role for "Loading…". It says nothing when there is
// nothing to say, so a page can show it without checking the count first.
export default function RatesNotice(props: RatesNoticeProps) {
  if (props.variant === 'unconverted' && props.count < 1) return null;

  const message =
    props.variant === 'unconverted'
      ? unconvertedMessage(props.count)
      : MESSAGES[props.variant ?? 'approximate'];

  return (
    <p role="note" className={styles.notice}>
      {message}
    </p>
  );
}
