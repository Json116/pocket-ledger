// Developer tools for local development only (see dev.js). Never run automatically.
import { writeMany } from './db.js';
import { STORES } from './schema.js';
import { isLocalDev } from './dev.js';
import { buildDemoData } from './demo-data.js';
import { starterCategories, cardPaymentCategory } from './starter-categories.js';
import { loadPosition } from './snapshots.js';

function assertLocal() {
  if (!isLocalDev()) throw new Error('Developer tools only work on the local preview.');
}

// Every store except settings (keeps the API key and backup date).
const DATA_STORES = Object.values(STORES).filter((name) => name !== STORES.settings);

/** Replaces all data in this browser with fictional demo data. */
export async function loadDemoData() {
  assertLocal();
  const demo = buildDemoData();
  await writeMany([
    ...DATA_STORES.map((store) => ({ store, clear: true })),
    ...demo.categories.map((put) => ({ store: STORES.categories, put })),
    ...demo.transactions.map((put) => ({ store: STORES.transactions, put })),
    ...demo.recurring.map((put) => ({ store: STORES.recurring, put })),
    ...demo.accounts.map((put) => ({ store: STORES.accounts, put })),
    ...demo.balances.map((put) => ({ store: STORES.balances, put })),
    ...demo.mortgages.map((put) => ({ store: STORES.mortgages, put })),
    ...demo.holdings.map((put) => ({ store: STORES.holdings, put })),
    ...demo.trades.map((put) => ({ store: STORES.trades, put })),
  ]);
  // The made-up history leads into today's demo totals (worked out from the demo
  // accounts just saved), so the net worth chart and "since last month" look natural.
  const { worth } = await loadPosition();
  const days = demo.snapshots.length;
  await writeMany(demo.snapshots.map((snap, i) => {
    const before = days - i; // days before today
    const liabilitiesCents = worth.liabilitiesCents + before * 2500;
    const netWorthCents = worth.netWorthCents - before * 1800 + Math.round(Math.sin(i / 6) * 60000);
    return { store: STORES.snapshots, put: { ...snap, netWorthCents, liabilitiesCents, assetsCents: netWorthCents + liabilitiesCents } };
  }));
  return demo;
}

/** Deletes all data (except settings) in this browser, then puts back the starter
 * categories, as on a fresh install. */
export async function clearAllData() {
  assertLocal();
  await writeMany([
    ...DATA_STORES.map((store) => ({ store, clear: true })),
    ...[...starterCategories(), cardPaymentCategory()].map((put) => ({ store: STORES.categories, put })),
  ]);
}
