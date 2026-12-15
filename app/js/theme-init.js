// Applies the saved light/dark choice before the page draws, so it never flashes.
// Loaded as a plain (non-module) script in <head>. Light is the default.
// Only this display preference is kept in localStorage; never financial data.
try {
  if (localStorage.getItem('pocket-ledger-theme') === 'dark') {
    document.documentElement.dataset.theme = 'dark';
    // Browser/status bar colour = page background (--color-bg in dark mode)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#0E1017');
  }
} catch {
  // Storage unavailable: stay light.
}
