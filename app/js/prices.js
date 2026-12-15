// Live prices from Finnhub's quote endpoint (https://finnhub.io/api/v1/quote).
//
// What is sent: only the ticker symbol and the API key, in the URL
// (?symbol=VTI&token=<key>), with no cookies and no referrer. Never amounts, share
// counts or anything else. The key lives only in this device's Settings record and is
// never exported.
//
// Every price is cached with its time (the prices store: { ticker, priceCents,
// previousCloseCents, fetchedAt, unknownAt? }). If a fetch fails, the last cached price
// stays in use; a holding never shows $0 because a price couldn't be fetched.
import { getAll, writeMany } from './db.js';
import { STORES } from './schema.js';
import { loadSettings } from './settings-store.js';
import { loadHoldings, loadTrades, position, sharesValue } from './investments.js';

export const QUOTE_URL = 'https://finnhub.io/api/v1/quote';
export const STALE_MS = 15 * 60 * 1000;      // fetch on open if the cache is older than this
export const MIN_REFETCH_MS = 60 * 1000;      // even on Refresh, not more than once a minute per ticker
export const REQUEST_GAP_MS = 2000;           // 30 requests a minute at most (free tier allows more)
export const API_KEY_MAX = 64;

/** The quote URL for one ticker: the only data that leaves the device. */
export function quoteUrl(ticker, key) {
  return `${QUOTE_URL}?symbol=${encodeURIComponent(ticker)}&token=${encodeURIComponent(key)}`;
}

/** Dollars from the API (a float) to cents, without float noise (123.4500001 -> 12345). */
export function dollarsToCents(value) {
  return Math.round(Number((value * 100).toFixed(4)));
}

/**
 * Reads a quote response. Finnhub answers an unknown symbol with zeros
 * ({ c: 0, pc: 0, ... }). Returns { priceCents, previousCloseCents } or null (not recognised).
 */
export function parseQuote(json) {
  const c = Number(json?.c);
  const pc = Number(json?.pc);
  if (!Number.isFinite(c) || c <= 0) return null;
  return { priceCents: dollarsToCents(c), previousCloseCents: Number.isFinite(pc) && pc > 0 ? dollarsToCents(pc) : null };
}

/** Checks a key typed in Settings (letters and numbers only). Returns null or a message. */
export function validateApiKey(key) {
  const k = (key ?? '').trim();
  if (!k) return 'Paste your Finnhub API key.';
  if (k.length > API_KEY_MAX || !/^[A-Za-z0-9]+$/.test(k)) return 'That doesn’t look like a Finnhub API key: it’s letters and numbers only.';
  return null;
}

/** Tickers to price: live holdings that still have shares, in capitals, without repeats. */
export function liveTickers(holdings, trades) {
  const byHolding = new Map();
  for (const t of trades) {
    if (!byHolding.has(t.holdingId)) byHolding.set(t.holdingId, []);
    byHolding.get(t.holdingId).push(t);
  }
  const out = new Set();
  for (const h of holdings) {
    if (h.priceSource === 'live' && !h.archived && position(byHolding.get(h.id) ?? []).sharesMicro > 0) out.add(h.ticker.toUpperCase());
  }
  return [...out].sort();
}

/** Which tickers need fetching now. force: Refresh / pull down (still at most once a minute each). */
export function tickersToFetch(tickers, cache, now, { force = false } = {}) {
  const limit = force ? MIN_REFETCH_MS : STALE_MS;
  return tickers.filter((t) => {
    const entry = cache.get(t);
    const last = Math.max(Date.parse(entry?.fetchedAt ?? '') || 0, Date.parse(entry?.unknownAt ?? '') || 0);
    return now - last >= limit;
  });
}

/** True when the last check found the ticker unknown (later than its last good price). */
export function isUnknown(entry) {
  return Boolean(entry?.unknownAt) && (!entry.fetchedAt || entry.unknownAt > entry.fetchedAt);
}

/** The time the shown prices are from: the oldest fetch among the tickers (null if none cached). */
export function pricesAsOf(tickers, cache) {
  const times = tickers.map((t) => cache.get(t)?.fetchedAt).filter(Boolean).sort();
  return times[0] ?? null;
}

/**
 * Today's change of live holdings: sum of shares x (price - previous close).
 * rows: portfolio(...).holdings. Returns { changeCents, percent } or null when no live price.
 */
export function todaysChange(rows) {
  let change = 0;
  let before = 0;
  let any = false;
  for (const r of rows) {
    const p = r.price;
    if (p?.source !== 'live' || p.previousCloseCents == null || r.position.sharesMicro === 0) continue;
    const prev = sharesValue(r.position.sharesMicro, p.previousCloseCents);
    change += r.valueCents - prev;
    before += prev;
    any = true;
  }
  return any ? { changeCents: change, percent: before > 0 ? (change * 100) / before : null } : null;
}

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/**
 * Fetches quotes one at a time, REQUEST_GAP_MS apart. Stops at the first problem that
 * would affect every ticker (offline, bad key, rate limit).
 * Returns { status: 'ok' | 'offline' | 'bad-key' | 'rate-limited' | 'error',
 *           prices: [{ ticker, priceCents, previousCloseCents }], unknown: [ticker] }.
 */
export async function fetchQuotes(tickers, key, { fetchFn = fetch, sleep = wait, gapMs = REQUEST_GAP_MS } = {}) {
  const prices = [];
  const unknown = [];
  for (const [i, ticker] of tickers.entries()) {
    if (i > 0) await sleep(gapMs);
    let response;
    try {
      response = await fetchFn(quoteUrl(ticker, key), { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
    } catch {
      return { status: 'offline', prices, unknown };
    }
    if (response.status === 401 || response.status === 403) return { status: 'bad-key', prices, unknown };
    if (response.status === 429) return { status: 'rate-limited', prices, unknown };
    if (!response.ok) return { status: 'error', prices, unknown };
    let json;
    try {
      json = await response.json();
    } catch {
      return { status: 'error', prices, unknown };
    }
    const quote = parseQuote(json);
    if (quote) prices.push({ ticker, ...quote });
    else unknown.push(ticker);
  }
  return { status: 'ok', prices, unknown };
}

// ---------- Refreshing (one at a time) ----------

/** The last refresh's outcome for this session, for the Investments screen. */
export const priceStatus = { status: null };
let running = null;

/**
 * Brings the cached prices up to date. force: Refresh / pull down. tickers: only these
 * (e.g. a holding just added). Resolves { status: 'ok' | 'no-key' | 'none' | 'fresh' |
 * 'offline' | 'bad-key' | 'rate-limited' | 'error', updated }; never throws.
 */
export function refreshPrices(options = {}) {
  // Queued, never in parallel: a second call (e.g. a holding just added) runs after the first.
  const next = (running ?? Promise.resolve()).then(() => doRefresh(options));
  running = next;
  next.finally(() => { if (running === next) running = null; });
  return next;
}

/** The price update in progress (a promise), or null. */
export function currentRefresh() {
  return running;
}

async function doRefresh({ force = false, tickers: only = null, now = Date.now, ...fetchOptions } = {}) {
  try {
    const [settings, holdings, trades, cached] = await Promise.all([loadSettings(), loadHoldings(), loadTrades(), getAll(STORES.prices)]);
    const all = liveTickers(holdings, trades).filter((t) => !only || only.includes(t));
    if (!all.length) return report('none');
    const key = (settings.finnhubApiKey ?? '').trim();
    if (!key) return report('no-key');
    const cache = new Map(cached.map((p) => [p.ticker, p]));
    const due = tickersToFetch(all, cache, now(), { force });
    if (!due.length) return report('fresh');
    const result = await fetchQuotes(due, key, fetchOptions);
    const at = new Date(now()).toISOString();
    const ops = [
      // A good price replaces the whole entry, clearing an older "not recognised".
      ...result.prices.map(({ ticker, priceCents, previousCloseCents }) => ({ store: STORES.prices, put: { ticker, priceCents, previousCloseCents, fetchedAt: at } })),
      // Not recognised: keep any older price, note when it was checked.
      ...result.unknown.map((ticker) => ({ store: STORES.prices, put: { ...(cache.get(ticker) ?? { ticker }), unknownAt: at } })),
    ];
    if (ops.length) await writeMany(ops);
    return report(result.status, result.prices.length);
  } catch (error) {
    console.error('Prices could not be updated:', error);
    return report('error');
  }
}

function report(status, updated = 0) {
  priceStatus.status = status;
  return { status, updated };
}
