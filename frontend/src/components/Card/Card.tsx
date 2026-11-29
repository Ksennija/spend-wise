import type { ReactNode } from "react";
import styles from "./Card.module.scss";

type CardProps = {
  title?: string; // the card's heading, an h2 above the content
  children: ReactNode;
};

// A white card with a thin border, as in the designs, and an optional heading. It is a section of
// the page, so the page's own h1 stays the only top-level heading.
export default function Card({ title, children }: CardProps) {
  return (
    <section className={styles.card}>
      {title && <h2 className={styles.title}>{title}</h2>}
      {children}
    </section>
  );
}
