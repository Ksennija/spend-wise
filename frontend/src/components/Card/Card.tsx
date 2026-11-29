import { useId, type ReactNode } from "react";
import styles from "./Card.module.scss";

type CardProps = {
  title?: string; // the card's heading, an h2 at the top; it also gives the card its name
  aside?: ReactNode; // something on the right of the heading, e.g. a count or a link
  as?: "section" | "article"; // the element, for a card that stands for one self-contained item
  className?: string; // for the page to place the card, e.g. a gap above it
  children: ReactNode;
};

// A white card with a thin border, as in the designs, and an optional heading. With a heading the
// card is named after it, so screen readers announce it. The page's own h1 stays the only
// top-level heading.
export default function Card({
  title,
  aside,
  as: Element = "section",
  className,
  children,
}: CardProps) {
  const titleId = useId();
  const classes = [styles.card, className].filter(Boolean).join(" ");

  return (
    <Element className={classes} aria-labelledby={title ? titleId : undefined}>
      {title && (
        <div className={styles.head}>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          {aside}
        </div>
      )}
      {children}
    </Element>
  );
}
