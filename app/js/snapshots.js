// Net worth and the daily snapshots behind the growth charts (Investments now,
// Overview in step 15).
//
// A snapshot is one record per day (keyed by date): { date, netWorthCents, assetsCents,
// liabilitiesCents, portfolioCents, investedCents }. Today's is written when the app
// opens and again after prices update, so the day keeps its latest figures; earlier
// days are never changed. The charts start on the first day there is a snapshot
// (history isn't back-filled).
import { getAll, put } from './db.js';
import { STORES } from './schema.js';
import { sumCents } from './money.js';
import { toISODate, fromISODate } from './dates.js';
import { accountSummaries, groupTotals, loadAccounts, loadBalances } from './accounts.js';
import { loadMortgages } from './mortgage.js';
import { loadAllCardTransactions } from './cards.js';
import { loadCategories } from './categories.js';
import { portfolio, valueByAccount, loadHoldings, loadTrades, loadPrices } from './investments.js';

export const RANGES = ['1M', '3M', '1Y', 'All'];
const RANGE_MONTHS = { '1M': 1, '3M': 3, '1Y': 12 };

/**
 * Net worth: active accounts' assets (a retirement account's balance already includes
 * its holdings) plus holdings in no active account, minus liabilities.
 * holdingRows: portfolio(...).holdings.
 */
export function netWorth(summaries, holdingRows) {
  const { assetsCents, liabilitiesCents } = groupTotals(summaries);
  const activeIds = new Set(summaries.filter((s) => !s.account.archived).map((s) => s.account.id));
  const loose = sumCents(holdingRows.filter((r) => !activeIds.has(r.holding.accountId)).map((r) => r.valueCents));
  const assets = assetsCents + loose;
  return { assetsCents: assets, liabilitiesCents, netWorthCents: assets - liabilitiesCents };
}

/** Today's snapshot record from the totals. */
export function snapshotRecord(date, worth, p) {
  return {
    date,
    netWorthCents: worth.netWorthCents,
    assetsCents: worth.assetsCents,
    liabilitiesCents: worth.liabilitiesCents,
    portfolioCents: p.valueCents,
    investedCents: p.costBasisCents,
  };
}

/** First day shown for a range ("1M" from 2026-12-15 -> "2026-11-15"; month ends clamp); null for All. */
export function rangeStart(range, today) {
  const months = RANGE_MONTHS[range];
  if (!months) return null;
  const d = fromISODate(today);
  const target = new Date(d.getFullYear(), d.getMonth() - months, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d.getDate(), last));
  return toISODate(target);
}

/**
 * The snapshots in a range, oldest first, with x from 0 (first shown day) to 1 (last),
 * spaced by date so gaps (days the app wasn't opened) show as straight segments.
 */
export function rangePoints(snapshots, range, today) {
  const start = rangeStart(range, today);
  const shown = snapshots.filter((s) => (!start || s.date >= start) && s.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  if (!shown.length) return [];
  const t0 = fromISODate(shown[0].date).getTime();
  const span = fromISODate(shown.at(-1).date).getTime() - t0;
  return shown.map((s) => ({ ...s, x: span ? (fromISODate(s.date).getTime() - t0) / span : 1 }));
}

// ---------- Storage ----------

export function loadSnapshots() {
  return getAll(STORES.snapshots);
}

/** Everything the totals need, loaded together. */
export async function loadPosition(today = toISODate()) {
  const [accounts, balances, mortgages, cardTransactions, categories, holdings, trades, prices] = await Promise.all([
    loadAccounts(), loadBalances(), loadMortgages(), loadAllCardTransactions(), loadCategories(),
    loadHoldings(), loadTrades(), loadPrices(),
  ]);
  const p = portfolio(holdings, trades, new Map(prices.map((x) => [x.ticker, x])));
  const summaries = accountSummaries(accounts, balances, today, mortgages, {
    transactions: cardTransactions, categoriesById: new Map(categories.map((c) => [c.id, c])),
  }, valueByAccount(p.holdings));
  return { accounts, holdings, summaries, portfolio: p, worth: netWorth(summaries, p.holdings) };
}

/**
 * Writes today's snapshot (replacing an earlier one from today). Skipped while there
 * are no accounts and no holdings, so the charts don't begin with empty days.
 * Never throws: a snapshot must not stop the app.
 */
export async function saveTodaySnapshot(today = toISODate()) {
  try {
    const { accounts, holdings, portfolio: p, worth } = await loadPosition(today);
    if (!accounts.length && !holdings.length) return null;
    return await put(STORES.snapshots, snapshotRecord(today, worth, p));
  } catch (error) {
    console.error('Today’s snapshot could not be saved:', error);
    return null;
  }
}
