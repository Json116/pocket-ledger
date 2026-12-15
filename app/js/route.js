// Screen names and which tab each belongs to. URLs look like #/budget.

export const TABS = ['overview', 'budget', 'investments', 'accounts'];

export const SCREENS = {
  overview: { tab: 'overview' },
  budget: { tab: 'budget' },
  investments: { tab: 'investments' },
  accounts: { tab: 'accounts' },
  settings: { tab: 'overview' },            // opened from the gear on Overview
  categories: { tab: 'budget' },            // Manage categories, from the Budget tab
  recurring: { tab: 'budget' },             // Recurring items, from the Budget tab
  account: { tab: 'accounts' },             // one account: #/account/<id>
  schedule: { tab: 'accounts' },            // a mortgage's payment schedule: #/schedule/<accountId>
  holding: { tab: 'investments' },          // one holding: #/holding/<id>
  gallery: { tab: 'overview', dev: true },  // component gallery, local preview only
};

/** The screen for a location hash; unknown (or dev-only off the preview) -> overview. */
export function parseRoute(hash, { allowDev = false } = {}) {
  const name = String(hash ?? '').replace(/^#\/?/, '').split(/[/?]/)[0];
  const screen = Object.hasOwn(SCREENS, name) ? SCREENS[name] : null;
  if (!screen || (screen.dev && !allowDev)) return 'overview';
  return name;
}

export function tabFor(name) {
  return SCREENS[name]?.tab ?? 'overview';
}

/** The part after the screen name (#/account/abc -> "abc"), or null. */
export function routeParam(hash) {
  const part = String(hash ?? '').replace(/^#\/?/, '').split('?')[0].split('/')[1];
  return part ? decodeURIComponent(part) : null;
}
