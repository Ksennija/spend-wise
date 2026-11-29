import styles from "./Loading.module.scss";

type LoadingProps = {
  inline?: boolean; // a small note inside a card, instead of a box of its own
  announce?: boolean; // read out by screen readers; turn off where another status is on the page
};

// What a page shows while it waits for its data. Every page says it the same way. A screen reader
// is told once (role="status"), so a second "Loading…" on the same page must not announce itself.
export default function Loading({ inline = false, announce = true }: LoadingProps) {
  return (
    <p
      role={announce ? "status" : undefined}
      className={inline ? styles.inline : styles.box}
    >
      Loading…
    </p>
  );
}
