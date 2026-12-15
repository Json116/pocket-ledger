// Portfolio maths (pure, integer) and storage for holdings and trades.
//
// Shares are stored as whole millionths of a share ("sharesMicro": 12.5 shares =
// 12500000), so fractional shares up to 6 decimal places are exact. Prices and money
// are integer cents. Products that could pass 2^53 use BigInt.
//
// Cost basis uses the average cost method (tracking only, not tax reporting):
//   buy / reinvested dividend  shares +, cost + shares x price (+ fees)
//   sell                        cost - average cost of the shares sold;
//                               realized gain = proceeds - fees - that cost
//   split                       shares x ratio, cost unchanged
import { getAll, getAllByIndex, writeMany } from './db.js';
import { STORES } from './schema.js';
import { isCents, sumCents } from './money.js';
import { isISODate } from './dates.js';
import { newId } from './records.js';

export const MICRO = 1000000;
export const TRADE_TYPES = ['buy', 'sell', 'dividend', 'split'];
export const TRADE_LABELS = { buy: 'Buy', sell: 'Sell', dividend: 'Reinvested dividend', split: 'Split' };
export const PRICE_SOURCES = ['live', 'manual'];
export const SYMBOL_MAX = 40;
// Accounts a holding can belong to (its balance then comes from its holdings).
export const HOLDING_ACCOUNT_TYPES = ['retirement', 'other asset'];

/** a x b / c rounded half up (away from zero for negatives), exact for any size. */
export function mulDiv(a, b, c) {
  const n = BigInt(a) * BigInt(b);
  const d = BigInt(c);
  const q = n / d;
  const r = n % d;
  const twice = (r < 0n ? -r : r) * 2n;
  const adjust = twice >= (d < 0n ? -d : d) ? (n < 0n === d < 0n ? 1n : -1n) : 0n;
  return Number(q + adjust);
}

/** Money for a number of shares at a price per share (cents). */
export function sharesValue(sharesMicro, priceCents) {
  return mulDiv(sharesMicro, priceCents, MICRO);
}

/** Parses shares typed by the user ("12.5", "0.000001", "1,000"): micro-shares > 0, or null. */
export function parseShares(text) {
  const s = String(text ?? '').replace(/[\s,]/g, '');
  if (!/^(\d+(\.\d{0,6})?|\.\d{1,6})$/.test(s)) return null;
  const [whole, fraction = ''] = s.split('.');
  const micro = Number(whole || '0') * MICRO + Number(fraction.padEnd(6, '0'));
  return Number.isSafeInteger(micro) && micro > 0 ? micro : null;
}

/** 12500000 -> "12.5", 1234000000 -> "1,234". */
export function formatShares(sharesMicro) {
  const whole = Math.trunc(sharesMicro / MICRO);
  const fraction = String(Math.abs(sharesMicro % MICRO)).padStart(6, '0').replace(/0+$/, '');
  return `${whole.toLocaleString('en-US')}${fraction ? `.${fraction}` : ''}`;
}

/** "12.5 shares", "1 share" */
export function sharesText(sharesMicro) {
  return `${formatShares(sharesMicro)} share${sharesMicro === MICRO ? '' : 's'}`;
}

/** Parses a split ratio: "2:1", "3 for 2", "1:10", "2" (= 2:1). Returns { to, from } or null. */
export function parseRatio(text) {
  const m = String(text ?? '').trim().match(/^(\d{1,4})\s*(?:(?::|\/|for)\s*(\d{1,4}))?$/i);
  if (!m) return null;
  const to = Number(m[1]);
  const from = m[2] ? Number(m[2]) : 1;
  return to > 0 && from > 0 && to !== from ? { to, from } : null;
}

export function sortTrades(trades) {
  return [...trades].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.createdAt ?? '').localeCompare(b.createdAt ?? '')));
}

/**
 * A holding's position from its trades (in date order).
 * Returns { sharesMicro, costBasisCents, realizedCents, lastTrade (latest trade with a
 * price, or null), problem: null or { tradeId, date, message } }.
 */
export function position(trades) {
  let shares = 0;
  let cost = 0;
  let realized = 0;
  let lastTrade = null;
  for (const t of sortTrades(trades)) {
    const fees = t.feesCents ?? 0;
    if (t.type === 'buy' || t.type === 'dividend') {
      shares += t.sharesMicro;
      cost += sharesValue(t.sharesMicro, t.priceCents) + fees;
    } else if (t.type === 'sell') {
      if (t.sharesMicro > shares) {
        return { sharesMicro: shares, costBasisCents: cost, realizedCents: realized, lastTrade, problem: { tradeId: t.id, date: t.date, message: `This sells more shares than you had on that date (${formatShares(shares)}).` } };
      }
      const costOut = t.sharesMicro === shares ? cost : mulDiv(cost, t.sharesMicro, shares);
      realized += sharesValue(t.sharesMicro, t.priceCents) - fees - costOut;
      cost -= costOut;
      shares -= t.sharesMicro;
    } else if (t.type === 'split') {
      shares = mulDiv(shares, t.ratioTo, t.ratioFrom);
    }
    if (t.type !== 'split') lastTrade = t;
  }
  return { sharesMicro: shares, costBasisCents: cost, realizedCents: realized, lastTrade, problem: null };
}

/**
 * The price a holding is valued at:
 *   manual  its manual price and date
 *   live    the cached live price (step 13), else the last trade's price
 * Returns { priceCents, date (YYYY-MM-DD) or fetchedAt (ISO), source: 'manual' | 'live' | 'trade' } or null.
 */
export function currentPrice(holding, pos, cache = null) {
  if (holding.priceSource === 'manual' && holding.manualPriceCents != null) {
    return { priceCents: holding.manualPriceCents, date: holding.manualPriceDate, source: 'manual' };
  }
  if (holding.priceSource === 'live' && cache?.priceCents != null) {
    return { priceCents: cache.priceCents, fetchedAt: cache.fetchedAt, previousCloseCents: cache.previousCloseCents ?? null, source: 'live' };
  }
  if (pos.lastTrade) return { priceCents: pos.lastTrade.priceCents, date: pos.lastTrade.date, source: 'trade' };
  return null;
}

/** Gain and percent of cost (null percent when there's no cost). */
export function gain(valueCents, costCents) {
  const gainCents = valueCents - costCents;
  return { gainCents, percent: costCents > 0 ? (gainCents * 100) / costCents : null };
}

/**
 * Every holding valued. prices: Map ticker -> cache entry.
 * Returns { holdings: [{ holding, position, price, valueCents, costBasisCents,
 *   gainCents, percent, averageCostCents }], valueCents, costBasisCents, gainCents,
 *   percent, realizedCents } (totals over all holdings, including closed ones' realized gains).
 */
export function portfolio(holdings, trades, prices = new Map()) {
  const byHolding = new Map(holdings.map((h) => [h.id, []]));
  for (const t of trades) byHolding.get(t.holdingId)?.push(t);
  const rows = holdings.map((holding) => {
    const pos = position(byHolding.get(holding.id));
    const price = currentPrice(holding, pos, prices.get(holding.ticker?.toUpperCase()));
    const valueCents = price ? sharesValue(pos.sharesMicro, price.priceCents) : 0;
    const g = gain(valueCents, pos.costBasisCents);
    return {
      holding, position: pos, price, valueCents, costBasisCents: pos.costBasisCents, ...g,
      averageCostCents: pos.sharesMicro > 0 ? mulDiv(pos.costBasisCents, MICRO, pos.sharesMicro) : null,
    };
  });
  const valueCents = sumCents(rows.map((r) => r.valueCents));
  const costBasisCents = sumCents(rows.map((r) => r.costBasisCents));
  return {
    holdings: rows,
    valueCents,
    costBasisCents,
    ...gain(valueCents, costBasisCents),
    realizedCents: sumCents(rows.map((r) => r.position.realizedCents)),
  };
}

/** Value of the holdings that belong to each account: Map accountId -> { valueCents, count }. */
export function valueByAccount(rows) {
  const out = new Map();
  for (const r of rows) {
    const id = r.holding.accountId;
    if (!id || r.holding.archived) continue;
    const entry = out.get(id) ?? { valueCents: 0, count: 0 };
    entry.valueCents += r.valueCents;
    entry.count += 1;
    out.set(id, entry);
  }
  return out;
}

// ---------- Validation ----------

/** Checks a holding. Returns null or { field, message }. */
export function validateHolding({ ticker, priceSource, manualPriceCents, manualPriceDate }, others) {
  const fail = (field, message) => ({ field, message });
  const name = (ticker ?? '').trim();
  if (!PRICE_SOURCES.includes(priceSource)) return fail('source', 'Choose where the price comes from.');
  if (!name) return fail('ticker', priceSource === 'live' ? 'Enter the ticker symbol, for example VTI.' : 'Enter a name, for example Target Date Fund.');
  if (name.length > SYMBOL_MAX) return fail('ticker', `Keep it under ${SYMBOL_MAX} characters.`);
  if (priceSource === 'live' && !/^[A-Za-z0-9.\-:^]{1,15}$/.test(name)) return fail('ticker', 'A ticker has only letters, numbers, dots or dashes, for example BRK.B.');
  if (others.some((h) => h.ticker.trim().toLowerCase() === name.toLowerCase())) return fail('ticker', `You already have “${name}”. Add a trade to it instead.`);
  if (priceSource === 'manual' && manualPriceCents != null) {
    if (!(isCents(manualPriceCents) && manualPriceCents > 0)) return fail('price', 'Enter the price per share.');
    if (!isISODate(manualPriceDate)) return fail('priceDate', 'Choose the date of the price.');
  }
  return null;
}

/**
 * Checks a trade, and that the holding's trades still add up with it (no selling
 * more than you had). others: the holding's other trades. Returns null or { field, message }.
 */
export function validateTrade(trade, others, today) {
  const problem = validateTradeFields(trade, today);
  if (problem) return problem;
  const pos = position([...others, trade]);
  if (pos.problem) {
    return pos.problem.tradeId === trade.id
      ? { field: 'shares', message: pos.problem.message }
      : { field: 'date', message: `With this change, a later sale (${pos.problem.date}) would sell more shares than you had.` };
  }
  return null;
}

/** Checks one trade's own fields (not how it fits with the others). Returns null or { field, message }. */
export function validateTradeFields(trade, today) {
  const fail = (field, message) => ({ field, message });
  if (!TRADE_TYPES.includes(trade.type)) return fail('type', 'Choose the kind of trade.');
  if (!isISODate(trade.date)) return fail('date', 'Choose a date.');
  if (trade.date > today) return fail('date', 'The date can’t be in the future.');
  if (trade.type === 'split') {
    if (!(Number.isInteger(trade.ratioTo) && Number.isInteger(trade.ratioFrom) && trade.ratioTo > 0 && trade.ratioFrom > 0 && trade.ratioTo !== trade.ratioFrom)) {
      return fail('ratio', 'Enter the split, for example 2:1 (2 new shares for each 1).');
    }
  } else {
    if (!(Number.isSafeInteger(trade.sharesMicro) && trade.sharesMicro > 0)) return fail('shares', 'Enter the number of shares, for example 10 or 0.5.');
    if (!(isCents(trade.priceCents) && trade.priceCents > 0)) return fail('price', 'Enter the price per share.');
    if (!(isCents(trade.feesCents ?? 0) && (trade.feesCents ?? 0) >= 0)) return fail('fees', 'Enter the fees, or leave them empty.');
  }
  return null;
}

// ---------- Storage ----------

export function loadHoldings() {
  return getAll(STORES.holdings);
}

export function loadTrades() {
  return getAll(STORES.trades);
}

export function loadHoldingTrades(holdingId) {
  return getAllByIndex(STORES.trades, 'holdingId', holdingId);
}

export function loadPrices() {
  return getAll(STORES.prices);
}

/** A new holding is saved with its first trade, in one step. */
export async function saveHolding(holding, firstTrade = null) {
  const record = { ...holding, id: holding.id ?? newId(), ticker: holding.ticker.trim() };
  const [saved] = await writeMany([
    { store: STORES.holdings, put: record },
    ...(firstTrade ? [{ store: STORES.trades, put: { ...firstTrade, holdingId: record.id } }] : []),
  ]);
  return saved;
}

export function saveTrade(trade) {
  return writeMany([{ store: STORES.trades, put: trade }]);
}

export function deleteTrade(id) {
  return writeMany([{ store: STORES.trades, delete: id }]);
}

/** Deletes a holding and all its trades. */
export async function deleteHolding(id) {
  const trades = await loadHoldingTrades(id);
  await writeMany([
    ...trades.map((t) => ({ store: STORES.trades, delete: t.id })),
    { store: STORES.holdings, delete: id },
  ]);
}
