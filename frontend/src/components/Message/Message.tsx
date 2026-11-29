import type { ReactNode } from "react";
import styles from "./Message.module.scss";

type MessageProps = {
  children: ReactNode;
  role?: "status"; // set it when screen readers should read the message out
};

// A line of text in a white bordered box, for a message that takes the place of a whole page's
// content: nothing to show yet, or still loading.
export default function Message({ children, role }: MessageProps) {
  return (
    <p role={role} className={styles.box}>
      {children}
    </p>
  );
}
