import { readPreference, savePreference } from "./preferences";

export const savedTheme = () =>
  readPreference("theme") === "dark" ? "dark" : "light";

// tokens.css reads the theme from <html>. Returns what puts it back to light,
// because the login page is always light.
export function showTheme(theme) {
  document.documentElement.dataset.theme = theme;
  savePreference("theme", theme);
  return () => {
    delete document.documentElement.dataset.theme;
  };
}
