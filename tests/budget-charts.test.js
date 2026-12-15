// Budget charts (build step 9): monthly totals and the money axis. Made-up values.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthsEnding, monthlyTotals, niceScale, niceRange } from '../app/js/budget-charts.js';
import { formatMoneyCompact } from '../app/js/money.js';

test('monthsEnding: 12 months, oldest first, across a year end', () => {
  const months = monthsEnding('2026-03');
  assert.equal(months.length, 12);
  assert.equal(months[0], '2025-04');
  assert.equal(months.at(-1), '2026-03');
  assert.deepEqual(monthsEnding('2026-01', 3), ['2025-11', '2025-12', '2026-01']);
});

test('monthlyTotals: income and spending per month; saving is neither', () => {
  const byId = new Map([
    ['food', { kind: 'expense' }], ['pay', { kind: 'income' }], ['save', { kind: 'saving' }],
  ]);
  const tx = (categoryId, amountCents, date) => ({ categoryId, amountCents, date });
  const totals = monthlyTotals([
    tx('pay', 400000, '2026-02-01'), tx('food', 1250, '2026-02-03'), tx('food', 10, '2026-02-28'),
    tx('save', 50000, '2026-02-15'), tx('food', 999, '2026-03-01'), tx('gone', 100, '2026-03-02'),
    tx('food', 5, '2025-12-31'), // outside the months asked for
  ], byId, ['2026-01', '2026-02', '2026-03']);
  assert.deepEqual(totals, [
    { month: '2026-01', incomeCents: 0, spentCents: 0 },
    { month: '2026-02', incomeCents: 400000, spentCents: 1260 },
    { month: '2026-03', incomeCents: 0, spentCents: 1099 },
  ]);
});

test('niceScale: round steps from zero that fit the largest value', () => {
  assert.deepEqual(niceScale(400000), { maxCents: 400000, ticks: [0, 100000, 200000, 300000, 400000] });
  assert.deepEqual(niceScale(1250000).ticks, [0, 500000, 1000000, 1500000]);
  assert.deepEqual(niceScale(94000).ticks, [0, 25000, 50000, 75000, 100000]);
  assert.deepEqual(niceScale(0), { maxCents: 10000, ticks: [0, 5000, 10000] }, 'empty year still has an axis');
  for (const max of [1, 99, 1999, 123456, 812345, 99999999, 400001]) {
    const { maxCents, ticks } = niceScale(max);
    assert.ok(maxCents >= max, `${max} fits`);
    assert.ok(ticks.length >= 2 && ticks.length <= 5, `${max}: ${ticks.length} ticks`);
    assert.equal(ticks[0], 0);
    assert.ok(ticks.every(Number.isSafeInteger));
  }
});

test('formatMoneyCompact for axis labels', () => {
  assert.equal(formatMoneyCompact(0), '$0');
  assert.equal(formatMoneyCompact(50000), '$500');
  assert.equal(formatMoneyCompact(150000), '$1.5K');
  assert.equal(formatMoneyCompact(400000), '$4K');
  assert.equal(formatMoneyCompact(150000000), '$1.5M');
});

test('niceRange: round bounds fitted to the values, not below zero for positive data', () => {
  assert.deepEqual(niceRange(860000, 900000), { minCents: 860000, maxCents: 900000 });
  assert.deepEqual(niceRange(1000000, 1100000), { minCents: 1000000, maxCents: 1100000 });
  assert.deepEqual(niceRange(1012345, 1098765), { minCents: 1000000, maxCents: 1100000 });
  assert.deepEqual(niceRange(5000, 5000), { minCents: 0, maxCents: 20000 }, 'one value: padded, floored at zero');
  assert.deepEqual(niceRange(-5000, 20000), { minCents: -10000, maxCents: 20000 }, 'overdrawn: goes below zero');
  for (const [a, b] of [[1, 2], [0, 99999999], [123456, 123999], [38000, 38001]]) {
    const r = niceRange(a, b);
    assert.ok(r.minCents <= a && r.maxCents >= b && r.maxCents > r.minCents, `${a}-${b}: ${JSON.stringify(r)}`);
  }
});
