// Service worker: keeps a copy of the app's own files so it opens instantly and works
// offline. It caches CODE ONLY, never financial data (that lives in IndexedDB) and
// never anything from another site (Finnhub prices are never touched here).
//
// VERSION is replaced with the commit id by the deploy workflow, so every deploy is a
// new service worker: the app then shows "Update available. Tap to reload." and only
// switches over when that is tapped.
const VERSION = '__BUILD_VERSION__';
const CACHE = `pocket-ledger-${VERSION}`;

// Every file the app needs (tests/app-files.test.js checks this matches app/).
const FILES = [
  './',
  'css/base.css',
  'css/charts.css',
  'css/components.css',
  'css/shell.css',
  'css/theme.css',
  'fonts/manrope-latin-500-normal.woff2',
  'fonts/manrope-latin-600-normal.woff2',
  'fonts/manrope-latin-700-normal.woff2',
  'fonts/manrope-latin-800-normal.woff2',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icons.svg',
  'index.html',
  'js/accounts.js',
  'js/app-state.js',
  'js/app.js',
  'js/backup-actions.js',
  'js/backup-store.js',
  'js/backup.js',
  'js/budget-charts.js',
  'js/budgets.js',
  'js/cards.js',
  'js/categories.js',
  'js/dates.js',
  'js/db.js',
  'js/demo-data.js',
  'js/dev-tools.js',
  'js/dev.js',
  'js/format.js',
  'js/investments.js',
  'js/money.js',
  'js/mortgage.js',
  'js/overview.js',
  'js/persist.js',
  'js/prices.js',
  'js/records.js',
  'js/recurring.js',
  'js/route.js',
  'js/schema.js',
  'js/screens/account.js',
  'js/screens/accounts.js',
  'js/screens/budget.js',
  'js/screens/card-fields.js',
  'js/screens/categories.js',
  'js/screens/coming-soon.js',
  'js/screens/gallery.js',
  'js/screens/holding.js',
  'js/screens/investment-format.js',
  'js/screens/investments.js',
  'js/screens/mortgage.js',
  'js/screens/overview.js',
  'js/screens/recurring.js',
  'js/screens/settings.js',
  'js/settings-store.js',
  'js/shell.js',
  'js/snapshots.js',
  'js/starter-categories.js',
  'js/theme-init.js',
  'js/theme.js',
  'js/transactions.js',
  'js/ui/charts.js',
  'js/ui/components.js',
  'js/ui/dom.js',
  'js/ui/pull-refresh.js',
  'js/ui/share.js',
  'js/ui/sheet.js',
  'js/updates.js',
  'manifest.webmanifest',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' skips the browser's HTTP cache, so the copy matches this version.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  // Remove copies of older versions.
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith('pocket-ledger-') && key !== CACHE).map((key) => caches.delete(key)),
  )));
});

self.addEventListener('message', (event) => {
  // Sent when "Update available. Tap to reload." is tapped.
  if (event.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Only this app's own files. Anything else (e.g. Finnhub) goes to the network untouched.
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // Opening the app (any page navigation) always gets the cached index page.
    const cached = request.mode === 'navigate'
      ? await cache.match('./')
      : await cache.match(request, { ignoreSearch: true });
    return cached ?? fetch(request);
  })());
});
