import { useTheme } from "../../hooks/useTheme";
import styles from "./ThemeToggle.module.scss";

// One button that switches the dark theme on and off. The name stays "Dark mode" and aria-pressed
// tells the state, so a screen reader says "Dark mode, toggle button, pressed".
export default function ThemeToggle() {
  const { theme, toggle } = useTheme();

  return (
    <button
      type="button"
      className={styles.toggle}
      aria-label="Dark mode"
      aria-pressed={theme === "dark"}
      onClick={toggle}
    >
      <span aria-hidden="true">◐</span>
      <span className={styles.text} aria-hidden="true">
        Dark mode
      </span>
    </button>
  );
}
