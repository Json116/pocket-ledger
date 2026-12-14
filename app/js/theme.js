// Light/dark theme choice. Light is the default; dark only when chosen in Settings.
// The choice is a display preference kept in localStorage (key below), read by
// theme-init.js before the page draws. No financial data is stored here.

export const THEME_KEY = 'pocket-ledger-theme';
export const THEMES = ['light', 'dark'];

/** The current theme: 'light' or 'dark'. */
export function getTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

/** Switch theme and remember the choice on this device. */
export function setTheme(theme) {
  if (!THEMES.includes(theme)) throw new Error(`Unknown theme: ${theme}`);
  if (theme === 'dark') document.documentElement.dataset.theme = 'dark';
  else delete document.documentElement.dataset.theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage unavailable: the choice lasts until the app is closed.
  }
}
