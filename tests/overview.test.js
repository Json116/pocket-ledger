// Overview maths (build step 15). All figures are made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changeSince, topAccounts, homeEquity, staleCount, pickBanner } from '../app/js/overview.js';

const summary = (id, type, balanceCents, extra = {}) => ({ account: { id, type, archived: false, ...extra.account }, balanceCents, ...extra });
const holdingRow = (valueCents, sharesMicro = 1000000) => ({ holding: { accountId: null }, valueCents, position: { sharesMicro } });

test('change since last month: same day last month, else the earliest day', () => {
  const snaps = [
    { date: '2026-10-20', netWorthCents: 1000 },
    { date: '2026-11-14', netWorthCents: 2000 },
    { date: '2026-11-16', netWorthCents: 3000 },
    { date: '2026-12-15', netWorthCents: 9999 }, // today: never the baseline
  ];
  assert.deepEqual(changeSince(snaps, 5000, '2026-12-15'), { changeCents: 3000, sinceDate: '2026-11-14' });
  assert.deepEqual(changeSince(snaps.slice(2), 5000, '2026-12-15'), { changeCents: 2000, sinceDate: '2026-11-16' }, 'short history');
  assert.deepEqual(changeSince([{ date: '2026-12-10', netWorthCents: 7000 }], 5000, '2026-12-15'), { changeCents: -2000, sinceDate: '2026-12-10' });
  assert.equal(changeSince([{ date: '2026-12-15', netWorthCents: 1 }], 5000, '2026-12-15'), null);
  assert.equal(changeSince([], 5000, '2026-12-15'), null);
});

test('largest accounts: debts by amount owed, archived left out, investments in no account as one entry', () => {
  const summaries = [
    summary('chk', 'checking', 300000),
    summary('mort', 'mortgage', 25000000),
    summary('home', 'property', 40000000),
    summary('old', 'savings', 99900000, { account: { archived: true } }),
    summary('car', 'vehicle', 1500000),
    summary('none', 'savings', null),
  ];
  const top = topAccounts(summaries, [holdingRow(600000), holdingRow(100000)]);
  assert.deepEqual(top.map((e) => e.investments ? `investments ${e.balanceCents}` : e.account.id), ['home', 'mort', 'car', 'investments 700000']);
  assert.equal(topAccounts(summaries, [holdingRow(5, 0)]).some((e) => e.investments), false, 'only sold holdings: no entry');
  assert.equal(topAccounts([], []).length, 0);
});

test('home equity uses the mortgages linked to the home', () => {
  const home = summary('home', 'property', 40000000);
  const summaries = [
    home,
    summary('m1', 'mortgage', 25000000, { mortgage: { details: { propertyAccountId: 'home' } } }),
    summary('m2', 'mortgage', 100000, { mortgage: { details: { propertyAccountId: 'cabin' } } }),
  ];
  assert.equal(homeEquity(home, summaries), 15000000);
  assert.equal(homeEquity(summary('cabin2', 'property', 5), summaries), null);
});

test('stale count leaves out archived accounts', () => {
  assert.equal(staleCount([
    summary('a', 'savings', 1, { staleDays: 45 }),
    summary('b', 'savings', 1, { staleDays: null }),
    summary('c', 'savings', 1, { staleDays: 60, account: { archived: true } }),
  ]), 1);
});

test('one banner, in priority order', () => {
  const warn = { state: 'warning', percentUsed: 93, leftCents: 12000 };
  const over = { state: 'over', percentUsed: 104, leftCents: -3600 };
  assert.equal(pickBanner({ backupText: 'Last backup 16 days ago.', budget: over, monthName: 'December', stale: 2 }).kind, 'backup');
  assert.deepEqual(pickBanner({ budget: warn, monthName: 'December', stale: 2 }), { kind: 'budget', text: 'December budget is 93% used, $120 left.' });
  assert.equal(pickBanner({ budget: over, monthName: 'December' }).text, 'December budget is 104% used, $36 over.');
  assert.equal(pickBanner({ budget: { state: 'warning', percentUsed: 90, leftCents: 1 }, stale: 1 }).text, '1 balance hasn’t been updated in over 30 days.', '90% exactly is not over 90%');
  assert.equal(pickBanner({ stale: 3 }).text, '3 balances haven’t been updated in over 30 days.');
  assert.equal(pickBanner({ budget: { state: 'none', percentUsed: null } }), null);
});
