const KEY = "roxana-appearance";

export const savedTheme = () =>
  localStorage.getItem(KEY) === "dark" ? "dark" : "light";

// tokens.css reads the theme from <html>. Returns what puts it back to light,
// because the login page is always light.
export function showTheme(theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(KEY, theme);
  return () => {
    delete document.documentElement.dataset.theme;
  };
}
