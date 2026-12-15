// Portfolio maths (build step 12). All tickers and figures are made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mulDiv, sharesValue, parseShares, formatShares, sharesText, parseRatio, position, currentPrice,
  gain, portfolio, valueByAccount, validateHolding, validateTrade, MICRO,
} from '../app/js/investments.js';
import { buildDemoData } from '../app/js/demo-data.js';
import { buildBackup, validateBackup } from '../app/js/backup.js';
import { accountSummaries } from '../app/js/accounts.js';

const S = (n) => Math.round(n * MICRO); // shares -> micro-shares (test helper, exact for these values)
let n = 0;
const trade = (type, date, shares, priceCents, extra = {}) => ({ id: `t${(n += 1)}`, holdingId: 'h', type, date, sharesMicro: shares == null ? undefined : S(shares), priceCents, feesCents: 0, createdAt: String(n).padStart(4, '0'), ...extra });

test('integer helpers: mulDiv rounds half up and never loses precision', () => {
  assert.equal(mulDiv(5, 1, 2), 3);
  assert.equal(mulDiv(-5, 1, 2), -3);
  assert.equal(mulDiv(4, 1, 3), 1);
  assert.equal(mulDiv(9_000_000_000_000_000, 7, 9_000_000), 7_000_000_000, 'far beyond 2^53 in the middle');
  assert.equal(sharesValue(S(12.5), 18720), 234000);
  assert.equal(sharesValue(S(0.333333), 10000), 3333, '$33.3333 rounds to $33.33');
  assert.equal(sharesValue(S(1.234567), 1), 1);
});

test('shares: parse, format', () => {
  assert.equal(parseShares('12.5'), 12500000);
  assert.equal(parseShares('0.000001'), 1);
  assert.equal(parseShares('1,000'), 1000000000);
  assert.equal(parseShares('.5'), 500000);
  for (const bad of ['', '0', '-1', '1.2345678', 'ten', '1e3']) assert.equal(parseShares(bad), null, bad);
  assert.equal(formatShares(12500000), '12.5');
  assert.equal(formatShares(1234000000), '1,234');
  assert.equal(formatShares(1), '0.000001');
  assert.equal(sharesText(MICRO), '1 share');
  assert.equal(sharesText(S(2)), '2 shares');
});

test('split ratios', () => {
  assert.deepEqual(parseRatio('2:1'), { to: 2, from: 1 });
  assert.deepEqual(parseRatio('3 for 2'), { to: 3, from: 2 });
  assert.deepEqual(parseRatio('1:10'), { to: 1, from: 10 }, 'reverse split');
  assert.deepEqual(parseRatio('4'), { to: 4, from: 1 });
  for (const bad of ['', '1:1', '0:2', 'two', '2:']) assert.equal(parseRatio(bad), null, bad);
});

test('average cost: buys, a sell, realized gain', () => {
  const pos = position([
    trade('buy', '2026-01-05', 10, 10000, { feesCents: 500 }),   // cost 1,005.00
    trade('buy', '2026-02-05', 10, 12000),                         // cost 2,205.00 for 20 (avg 110.25)
    trade('sell', '2026-03-05', 5, 13000, { feesCents: 100 }),    // proceeds 649.00, cost out 551.25
  ]);
  assert.equal(pos.sharesMicro, S(15));
  assert.equal(pos.costBasisCents, 220500 - 55125);
  assert.equal(pos.realizedCents, 65000 - 100 - 55125);
  assert.equal(pos.problem, null);
  assert.equal(pos.lastTrade.priceCents, 13000);
});

test('selling everything leaves exactly zero cost; a reinvested dividend adds shares and cost', () => {
  const pos = position([
    trade('buy', '2026-01-05', 3, 3333),
    trade('dividend', '2026-02-01', 0.25, 4000),
    trade('sell', '2026-03-01', 3.25, 5000),
  ]);
  assert.equal(pos.sharesMicro, 0);
  assert.equal(pos.costBasisCents, 0);
  assert.equal(pos.realizedCents, 16250 - (9999 + 1000));
});

test('splits multiply shares and keep the cost; reverse splits too', () => {
  const pos = position([trade('buy', '2026-01-05', 10, 20000), trade('split', '2026-02-01', null, undefined, { ratioTo: 2, ratioFrom: 1 })]);
  assert.equal(pos.sharesMicro, S(20));
  assert.equal(pos.costBasisCents, 200000);
  assert.equal(pos.lastTrade.type, 'buy', 'a split has no price');
  const reverse = position([trade('buy', '2026-01-05', 25, 100), trade('split', '2026-02-01', null, undefined, { ratioTo: 1, ratioFrom: 10 })]);
  assert.equal(reverse.sharesMicro, S(2.5));
});

test('trades count in date order, whatever order they were entered', () => {
  const late = trade('sell', '2026-03-01', 5, 1000);
  const early = trade('buy', '2026-01-01', 5, 800);
  assert.equal(position([late, early]).sharesMicro, 0);
  const tooMany = position([early, trade('sell', '2026-02-01', 6, 900)]);
  assert.match(tooMany.problem.message, /more shares than you had/);
});

test('price: manual, cached live, else the last trade', () => {
  const pos = position([trade('buy', '2026-01-05', 1, 5000)]);
  assert.deepEqual(currentPrice({ priceSource: 'manual', manualPriceCents: 5500, manualPriceDate: '2026-02-01' }, pos), { priceCents: 5500, date: '2026-02-01', source: 'manual' });
  assert.equal(currentPrice({ priceSource: 'live' }, pos, { priceCents: 6100, fetchedAt: 'x' }).source, 'live');
  assert.deepEqual(currentPrice({ priceSource: 'live' }, pos), { priceCents: 5000, date: '2026-01-05', source: 'trade' });
  assert.equal(currentPrice({ priceSource: 'live' }, position([])), null);
});

test('portfolio totals and gains', () => {
  const holdings = [
    { id: 'a', ticker: 'EXAMPLEA', priceSource: 'manual', manualPriceCents: 15000, manualPriceDate: '2026-03-01', accountId: 'ira' },
    { id: 'b', ticker: 'Example Fund', priceSource: 'manual', manualPriceCents: 900, manualPriceDate: '2026-03-01', accountId: null },
  ];
  const trades = [
    { ...trade('buy', '2026-01-05', 10, 10000), holdingId: 'a' },
    { ...trade('buy', '2026-01-05', 100, 1000), holdingId: 'b' },
  ];
  const p = portfolio(holdings, trades);
  assert.equal(p.valueCents, 150000 + 90000);
  assert.equal(p.costBasisCents, 100000 + 100000);
  assert.equal(p.gainCents, 40000);
  assert.equal(p.percent, 20);
  assert.deepEqual(p.holdings.map((r) => [r.gainCents, r.percent, r.averageCostCents]), [[50000, 50, 10000], [-10000, -10, 1000]]);
  assert.deepEqual([...valueByAccount(p.holdings)], [['ira', { valueCents: 150000, count: 1 }]]);
  assert.deepEqual(gain(0, 0), { gainCents: 0, percent: null });
});

test('validation: holdings', () => {
  const others = [{ ticker: 'EXAMPLEA' }];
  assert.equal(validateHolding({ ticker: 'EXB', priceSource: 'live' }, others), null);
  assert.equal(validateHolding({ ticker: 'BRK.B', priceSource: 'live' }, others), null);
  assert.equal(validateHolding({ ticker: 'examplea', priceSource: 'live' }, others).field, 'ticker');
  assert.equal(validateHolding({ ticker: 'Has spaces', priceSource: 'live' }, others).field, 'ticker');
  assert.equal(validateHolding({ ticker: 'Has spaces', priceSource: 'manual' }, others), null);
  assert.equal(validateHolding({ ticker: '', priceSource: 'manual' }, others).field, 'ticker');
  assert.equal(validateHolding({ ticker: 'X', priceSource: 'manual', manualPriceCents: 0, manualPriceDate: '2026-01-01' }, others).field, 'price');
});

test('validation: trades, including later sales that would no longer add up', () => {
  const buy = trade('buy', '2026-01-05', 10, 1000);
  const sell = trade('sell', '2026-03-01', 8, 1200);
  assert.equal(validateTrade(trade('buy', '2026-02-01', 1, 1000), [buy], '2026-03-15'), null);
  assert.equal(validateTrade(trade('buy', '2026-04-01', 1, 1000), [buy], '2026-03-15').field, 'date', 'future');
  assert.equal(validateTrade(trade('buy', '2026-02-01', 0, 1000, { sharesMicro: 0 }), [buy], '2026-03-15').field, 'shares');
  assert.equal(validateTrade(trade('buy', '2026-02-01', 1, 0), [buy], '2026-03-15').field, 'price');
  assert.equal(validateTrade(trade('sell', '2026-02-01', 11, 1000), [buy], '2026-03-15').field, 'shares');
  // Editing the buy down to 5 shares would break the later sale of 8.
  assert.match(validateTrade({ ...buy, sharesMicro: S(5) }, [sell], '2026-03-15').message, /later sale/);
  assert.equal(validateTrade(trade('split', '2026-02-01', null, undefined, { ratioTo: 1, ratioFrom: 1 }), [buy], '2026-03-15').field, 'ratio');
  assert.equal(validateTrade(trade('split', '2026-02-01', null, undefined, { ratioTo: 3, ratioFrom: 2 }), [buy], '2026-03-15'), null);
});

test('demo investments are valid; the demo 401(k) takes its balance from its holding', () => {
  const demo = buildDemoData(new Date(2026, 11, 15));
  const backup = JSON.parse(JSON.stringify(buildBackup(demo, {}, { schemaVersion: 4, now: new Date(2026, 11, 15) })));
  const checked = validateBackup(backup, { schemaVersion: 4 });
  assert.equal(checked.ok, true, (checked.errors ?? []).join('; '));
  const p = portfolio(demo.holdings, demo.trades);
  assert.deepEqual(p.holdings.map((r) => [r.holding.ticker, r.position.sharesMicro / MICRO]), [['DEMOA', 12], ['DEMOB', 40], ['Demo Target Fund', 101.5], ['DEMOC', 0]]);
  const summaries = accountSummaries(demo.accounts, demo.balances, '2026-12-15', [], null, valueByAccount(p.holdings));
  const k = summaries.find((s) => s.account.name === 'Demo 401(k)');
  assert.equal(k.balanceCents, sharesValue(101500000, 2740));
  assert.equal(k.holdings.count, 1);
});

test('backups check holdings and that trades add up', () => {
  const demo = buildDemoData(new Date(2026, 11, 15));
  const backup = JSON.parse(JSON.stringify(buildBackup(demo, {}, { schemaVersion: 4, now: new Date(2026, 11, 15) })));
  backup.data.holdings[1].priceSource = 'guess';
  backup.data.trades.find((t) => t.type === 'sell').sharesMicro = 999 * MICRO;
  const { errors } = validateBackup(backup, { schemaVersion: 4 });
  assert.ok(errors.some((e) => e.startsWith('Holding 2 (DEMOB) is invalid')), errors.join('\n'));
  assert.ok(errors.some((e) => e.includes('sell more shares than were bought')), errors.join('\n'));
});
