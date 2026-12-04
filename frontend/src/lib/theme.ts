export type Theme = "light" | "dark";

// The same key as the script in index.html, which sets the theme before the first paint.
export const THEME_KEY = "theme";

// The saved choice, or null when there is none or storage is blocked (private window, site data
// switched off).
export function readStoredTheme(): Theme | null {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

export function storeTheme(theme: Theme): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // The theme still applies for this visit; it is just not remembered.
  }
}

// What the system asks for. Light where the browser cannot tell.
export function systemTheme(): Theme {
  return typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

// Sets data-theme on <html>, which _tokens.scss reads.
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}
