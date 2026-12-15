// Accounts (build step 10): balances, totals, staleness, APY projection. Made-up values.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACCOUNT_TYPES, isLiability, sortBalances, latestBalance, staleDays, accountSummaries, groupTotals,
  apyInterest, apyProjection, parseApy, validateAccount, validateBalance, signedBalance, balanceHistory, historyPoints,
} from '../app/js/accounts.js';
import { routeParam, parseRoute } from '../app/js/route.js';
import { validateBackup, buildBackup } from '../app/js/backup.js';

const acct = (id, type, extra = {}) => ({ id, name: `Test ${id}`, type, sortOrder: 0, archived: false, ...extra });
const bal = (accountId, date, balanceCents, createdAt = '') => ({ id: `${accountId}-${date}-${balanceCents}`, accountId, date, balanceCents, createdAt });

test('types: the spec list, grouped as asset or liability', () => {
  assert.deepEqual(Object.keys(ACCOUNT_TYPES), ['checking', 'savings', 'retirement', 'property', 'vehicle', 'other asset', 'mortgage', 'loan', 'credit card', 'other debt']);
  assert.equal(isLiability({ type: 'mortgage' }), true);
  assert.equal(isLiability({ type: 'credit card' }), true);
  assert.equal(isLiability({ type: 'savings' }), false);
  assert.equal(signedBalance({ type: 'loan' }, 5000), -5000);
  assert.equal(signedBalance({ type: 'loan' }, 0), 0);
  assert.equal(signedBalance({ type: 'checking' }, 5000), 5000);
});

test('latest balance is the latest date, then the latest entered', () => {
  const entries = [bal('a', '2026-03-01', 100), bal('a', '2026-05-01', 300, 'x2'), bal('a', '2026-04-01', 200), bal('a', '2026-05-01', 250, 'x1')];
  assert.deepEqual(sortBalances(entries).map((e) => e.balanceCents), [100, 200, 250, 300]);
  assert.equal(latestBalance(entries).balanceCents, 300);
  assert.equal(latestBalance([]), null);
});

test('stale after more than 30 days', () => {
  assert.equal(staleDays('2026-03-01', '2026-03-31'), null);
  assert.equal(staleDays('2026-03-01', '2026-04-01'), 31);
  assert.equal(staleDays(null, '2026-04-01'), null);
});

test('summaries and totals: archived accounts left out, liabilities as owed', () => {
  const accounts = [
    acct('s', 'savings', { sortOrder: 2 }), acct('c', 'checking', { sortOrder: 1 }),
    acct('l', 'loan', { sortOrder: 3 }), acct('x', 'savings', { sortOrder: 4, archived: true }), acct('e', 'property', { sortOrder: 5 }),
  ];
  const balances = [
    bal('s', '2026-01-10', 100000), bal('s', '2026-03-10', 123456), bal('c', '2026-03-01', 5000),
    bal('l', '2026-03-05', 777700), bal('x', '2026-03-05', 999999),
  ];
  const summaries = accountSummaries(accounts, balances, '2026-04-15');
  assert.deepEqual(summaries.map((s) => [s.account.id, s.balanceCents, s.staleDays]), [
    ['c', 5000, 45], ['s', 123456, 36], ['l', 777700, 41], ['x', 999999, 41], ['e', null, null],
  ]);
  assert.deepEqual(groupTotals(summaries), { assetsCents: 128456, liabilitiesCents: 777700 });
});

test('a mortgage with loan details takes its balance from the schedule', () => {
  const accounts = [acct('m', 'mortgage'), acct('n', 'mortgage', { sortOrder: 1 })];
  const details = { id: 'd', accountId: 'm', principalCents: 1200000, ratePercent: 0, termMonths: 12, firstPaymentDate: '2026-01-01', paymentCents: 100000, extraPayments: [] };
  const summaries = accountSummaries(accounts, [bal('n', '2026-01-01', 5000)], '2026-03-15', [details]);
  assert.deepEqual(summaries.map((s) => [s.balanceCents, s.date, s.staleDays]), [[900000, '2026-03-15', null], [5000, '2026-01-01', 73]]);
  assert.equal(summaries[0].mortgage.summary.payoffDate, '2026-12-01');
  assert.equal(summaries[1].mortgage, null, 'no details: a balance updated by hand');
});

test('APY projection: one year at the APY, rounded to the cent', () => {
  assert.equal(apyInterest(1200000, 4.1), 49200);
  assert.equal(apyInterest(12345, 4.35), 537); // 537.0075
  assert.equal(apyInterest(100000, 0), 0);
  assert.equal(apyInterest(-5000, 4), 0);
  const fmt = (c) => `$${c / 100}`;
  assert.equal(apyProjection(1200000, 4.1, fmt), 'At 4.1% APY, $12000 becomes about $12492 in a year.');
  assert.equal(apyProjection(1200000, null, fmt), null);
});

test('parseApy and validation', () => {
  assert.equal(parseApy('4.1'), 4.1);
  assert.equal(parseApy(' 4.10 % '), 4.1);
  assert.equal(parseApy(''), null);
  assert.ok(Number.isNaN(parseApy('abc')));
  assert.ok(Number.isNaN(parseApy('4.123')));
  const others = [acct('o', 'checking', { name: 'Everyday' })];
  assert.equal(validateAccount({ name: 'Rainy day', type: 'savings', apyPercent: 4.1 }, others), null);
  assert.equal(validateAccount({ name: ' ', type: 'savings' }, others).field, 'name');
  assert.equal(validateAccount({ name: 'everyday', type: 'savings' }, others).field, 'name');
  assert.equal(validateAccount({ name: 'X', type: 'boat' }, others).field, 'type');
  assert.equal(validateAccount({ name: 'X', type: 'savings', apyPercent: NaN }, others).field, 'apy');
  assert.equal(validateAccount({ name: 'X', type: 'savings', apyPercent: 30 }, others).field, 'apy');
  assert.equal(validateAccount({ name: 'X', type: 'loan', apyPercent: 4 }, others).field, 'apy');
  assert.equal(validateBalance({ balanceCents: 0, date: '2026-03-01' }, '2026-03-01'), null);
  assert.equal(validateBalance({ balanceCents: -500, date: '2026-03-01' }, '2026-03-01'), null, 'overdrawn is allowed');
  assert.equal(validateBalance({ balanceCents: null, date: '2026-03-01' }, '2026-03-01').field, 'amount');
  assert.equal(validateBalance({ balanceCents: 5, date: '2026-03-02' }, '2026-03-01').field, 'date');
});

test('history: newest first, change as it counts toward net worth', () => {
  const loan = acct('l', 'loan');
  const rows = balanceHistory(loan, [bal('l', '2026-01-01', 10000), bal('l', '2026-02-01', 9000), bal('l', '2026-03-01', 9500)]);
  assert.deepEqual(rows.map((r) => [r.entry.date, r.changeCents]), [['2026-03-01', -500], ['2026-02-01', 1000], ['2026-01-01', null]]);
  const points = historyPoints([bal('a', '2026-01-11', 1), bal('a', '2026-01-01', 1), bal('a', '2026-01-21', 1)]);
  assert.deepEqual(points.map((p) => p.x), [0, 0.5, 1]);
});

test('routes: #/account/<id>', () => {
  assert.equal(parseRoute('#/account/abc-123'), 'account');
  assert.equal(routeParam('#/account/abc-123'), 'abc-123');
  assert.equal(routeParam('#/accounts'), null);
});

test('backups check accounts', () => {
  const data = { accounts: [acct('a', 'savings', { apyPercent: 4 }), acct('b', 'boat')], balances: [bal('a', '2026-01-01', 5)] };
  const backup = JSON.parse(JSON.stringify(buildBackup(data, {}, { schemaVersion: 3, now: new Date(2026, 0, 2) })));
  const result = validateBackup(backup, { schemaVersion: 3 });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.includes('Account 2 (Test b) has an unknown type')), result.errors.join('\n'));
});
