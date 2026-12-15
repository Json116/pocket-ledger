// Light/dark theme choice. Light is the default; dark only when chosen in Settings.
// The choice is a display preference kept in localStorage (key below), read by
// theme-init.js before the page draws. No financial data is stored here.

export const THEME_KEY = 'pocket-ledger-theme';
export const THEMES = ['light', 'dark'];
// Browser/status bar colour for each theme: the page background (--color-bg in theme.css).
export const THEME_COLORS = { light: '#F2F4F7', dark: '#0E1017' };

/** The current theme: 'light' or 'dark'. */
export function getTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

/** Switch theme and remember the choice on this device. */
export function setTheme(theme) {
  if (!THEMES.includes(theme)) throw new Error(`Unknown theme: ${theme}`);
  if (theme === 'dark') document.documentElement.dataset.theme = 'dark';
  else delete document.documentElement.dataset.theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme]);
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage unavailable: the choice lasts until the app is closed.
  }
}
