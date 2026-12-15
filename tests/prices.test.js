// Live price helpers (build step 13). Tickers, prices and the key are made up;
// no network: fetch is replaced by a fake.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  quoteUrl, dollarsToCents, parseQuote, validateApiKey, liveTickers, tickersToFetch, pricesAsOf,
  isUnknown, todaysChange, fetchQuotes, STALE_MS, MIN_REFETCH_MS,
} from '../app/js/prices.js';
import { portfolio, MICRO } from '../app/js/investments.js';

const KEY = 'fakekey123';

test('the request carries only the ticker and the key', () => {
  const url = new URL(quoteUrl('BRK.B', KEY));
  assert.equal(url.origin + url.pathname, 'https://finnhub.io/api/v1/quote');
  assert.deepEqual([...url.searchParams.keys()], ['symbol', 'token']);
  assert.equal(url.searchParams.get('symbol'), 'BRK.B');
  assert.equal(quoteUrl('A&B', KEY).includes('A%26B'), true);
});

test('quotes: dollars to cents, unknown symbols', () => {
  assert.equal(dollarsToCents(123.45), 12345);
  assert.equal(dollarsToCents(0.29), 29);
  assert.equal(dollarsToCents(1.005), 101);
  assert.equal(dollarsToCents(10.456), 1046);
  assert.deepEqual(parseQuote({ c: 101.5, pc: 100, d: 1.5, dp: 1.5 }), { priceCents: 10150, previousCloseCents: 10000 });
  assert.deepEqual(parseQuote({ c: 5, pc: 0 }), { priceCents: 500, previousCloseCents: null });
  assert.equal(parseQuote({ c: 0, d: null, dp: null, h: 0, l: 0, o: 0, pc: 0, t: 0 }), null, 'Finnhub answers an unknown symbol with zeros');
  assert.equal(parseQuote({ error: 'x' }), null);
});

test('API key check', () => {
  assert.equal(validateApiKey(' abc123XYZ '), null);
  assert.match(validateApiKey(''), /Paste/);
  assert.match(validateApiKey('has space'), /letters and numbers/);
  assert.match(validateApiKey('a'.repeat(65)), /letters and numbers/);
});

test('which tickers are priced and when', () => {
  const holdings = [
    { id: 'a', ticker: 'demoa', priceSource: 'live' },
    { id: 'b', ticker: 'Fund', priceSource: 'manual' },
    { id: 'c', ticker: 'DEMOC', priceSource: 'live' },             // sold out
    { id: 'd', ticker: 'DEMOD', priceSource: 'live', archived: true },
    { id: 'e', ticker: 'DEMOA', priceSource: 'live' },             // same ticker twice
  ];
  const buy = (holdingId) => ({ id: `t${holdingId}`, holdingId, type: 'buy', date: '2026-01-01', sharesMicro: MICRO, priceCents: 100 });
  const trades = ['a', 'b', 'c', 'd', 'e'].map(buy).concat({ id: 'sc', holdingId: 'c', type: 'sell', date: '2026-02-01', sharesMicro: MICRO, priceCents: 100 });
  assert.deepEqual(liveTickers(holdings, trades), ['DEMOA']);

  const now = Date.parse('2026-12-15T15:00:00Z');
  const ago = (ms) => new Date(now - ms).toISOString();
  const cache = new Map([
    ['OLD', { fetchedAt: ago(STALE_MS) }],
    ['NEW', { fetchedAt: ago(STALE_MS - 1) }],
    ['JUST', { fetchedAt: ago(MIN_REFETCH_MS - 1) }],
    ['GONE', { unknownAt: ago(1000) }],
  ]);
  assert.deepEqual(tickersToFetch(['OLD', 'NEW', 'JUST', 'GONE', 'NONE'], cache, now), ['OLD', 'NONE']);
  assert.deepEqual(tickersToFetch(['OLD', 'NEW', 'JUST', 'GONE', 'NONE'], cache, now, { force: true }), ['OLD', 'NEW', 'NONE'], 'Refresh still waits a minute per ticker');
  assert.equal(pricesAsOf(['OLD', 'NEW', 'NONE'], cache), ago(STALE_MS));
  assert.equal(pricesAsOf(['NONE'], cache), null);
  assert.equal(isUnknown({ unknownAt: ago(10) }), true);
  assert.equal(isUnknown({ fetchedAt: ago(5), unknownAt: ago(10) }), false);
  assert.equal(isUnknown({ fetchedAt: ago(10), unknownAt: ago(5), priceCents: 100 }), true);
});

test("today's change counts live prices with a previous close", () => {
  const holdings = [
    { id: 'a', ticker: 'DEMOA', priceSource: 'live' },
    { id: 'b', ticker: 'Fund', priceSource: 'manual', manualPriceCents: 2000, manualPriceDate: '2026-12-01' },
  ];
  const trades = [
    { id: '1', holdingId: 'a', type: 'buy', date: '2026-01-01', sharesMicro: 10 * MICRO, priceCents: 9000 },
    { id: '2', holdingId: 'b', type: 'buy', date: '2026-01-01', sharesMicro: 5 * MICRO, priceCents: 1000 },
  ];
  const prices = new Map([['DEMOA', { ticker: 'DEMOA', priceCents: 10150, previousCloseCents: 10000, fetchedAt: 'x' }]]);
  const p = portfolio(holdings, trades, prices);
  assert.deepEqual(todaysChange(p.holdings), { changeCents: 1500, percent: 1.5 });
  assert.equal(todaysChange(portfolio(holdings, trades).holdings), null, 'no live prices');
});

function fakeFetch(answers) {
  const calls = [];
  const fn = async (url, options) => {
    calls.push({ url, options });
    const symbol = new URL(url).searchParams.get('symbol');
    const a = answers[symbol];
    if (a === 'offline') throw new TypeError('Load failed');
    if (typeof a === 'number') return { ok: false, status: a, json: async () => ({ error: 'x' }) };
    return { ok: true, status: 200, json: async () => a };
  };
  return { fn, calls };
}

test('fetching: one at a time, spaced, no cookies or referrer', async () => {
  const { fn, calls } = fakeFetch({ AAA: { c: 10, pc: 9 }, BBB: { c: 0, pc: 0 }, CCC: { c: 1.25, pc: 1.5 } });
  const sleeps = [];
  const r = await fetchQuotes(['AAA', 'BBB', 'CCC'], KEY, { fetchFn: fn, sleep: async (ms) => { sleeps.push(ms); } });
  assert.equal(r.status, 'ok');
  assert.deepEqual(r.prices, [{ ticker: 'AAA', priceCents: 1000, previousCloseCents: 900 }, { ticker: 'CCC', priceCents: 125, previousCloseCents: 150 }]);
  assert.deepEqual(r.unknown, ['BBB']);
  assert.deepEqual(sleeps, [2000, 2000], '30 a minute at most');
  assert.ok(calls.every((c) => c.options.credentials === 'omit' && c.options.referrerPolicy === 'no-referrer'));
});

test('fetching stops at problems that affect every ticker, keeping what it got', async () => {
  const sleep = async () => {};
  for (const [answer, status] of [['offline', 'offline'], [401, 'bad-key'], [403, 'bad-key'], [429, 'rate-limited'], [500, 'error']]) {
    const { fn, calls } = fakeFetch({ AAA: { c: 10, pc: 9 }, BBB: answer, CCC: { c: 1, pc: 1 } });
    const r = await fetchQuotes(['AAA', 'BBB', 'CCC'], KEY, { fetchFn: fn, sleep });
    assert.equal(r.status, status);
    assert.equal(r.prices.length, 1);
    assert.equal(calls.length, 2, `${status}: stops before CCC`);
  }
});
