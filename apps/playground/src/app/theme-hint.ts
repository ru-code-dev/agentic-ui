/**
 * The theme of the kit shown last, kept apart from the workspace store so that `index.html` can
 * paint the first frame before any script of the app runs (its inline script reads the same key).
 */
export const THEME_HINT_KEY = "agentic-ui-theme";

export function rememberTheme(mode: "light" | "dark"): void {
  localStorage.setItem(THEME_HINT_KEY, mode);
}
