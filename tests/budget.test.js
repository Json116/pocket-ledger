// Categories and transactions (build step 4). Made-up values only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_CATEGORIES, starterCategories } from '../app/js/starter-categories.js';
import { sortCategories, categoriesForPicker, CATEGORY_KINDS } from '../app/js/categories.js';
import { summarize, validateTransaction, sortTransactions, monthRange, NOTE_MAX_LENGTH } from '../app/js/transactions.js';
import { CATEGORY_COLORS } from '../app/js/ui/components.js';
import { read } from './helpers.js';

test('starter categories: the spec list, with kinds, colours and icons', () => {
  const names = (kind) => STARTER_CATEGORIES.filter((c) => c[1] === kind).map((c) => c[0]);
  assert.deepEqual(names('expense'), ['Groceries', 'Dining out', 'Housing', 'Utilities', 'Transport', 'Health',
    'Shopping', 'Entertainment', 'Subscriptions', 'Gifts', 'Other']);
  assert.deepEqual(names('income'), ['Salary', 'Other income']);
  assert.deepEqual(names('saving'), ['Savings', 'Investments']);
  const sprite = read('app/icons/icons.svg');
  for (const [name, kind, color, icon] of STARTER_CATEGORIES) {
    assert.ok(CATEGORY_KINDS.includes(kind), name);
    assert.ok(CATEGORY_COLORS.includes(color), name);
    assert.match(sprite, new RegExp(`<symbol id="${icon}"`), `${name} icon ${icon}`);
  }
});

test('starter categories: neighbouring tiles in the 2-column grid have different colours', () => {
  const colors = STARTER_CATEGORIES.filter((c) => c[1] === 'expense').map((c) => c[2]);
  for (let i = 0; i < colors.length; i += 1) {
    if (i % 2 === 0 && i + 1 < colors.length) assert.notEqual(colors[i], colors[i + 1], `row ${i / 2}`);
    if (i + 2 < colors.length) assert.notEqual(colors[i], colors[i + 2], `column at ${i}`);
  }
});

test('starter categories: records have no budgets and unique ids', () => {
  const records = starterCategories(new Date('2026-01-01T00:00:00Z'));
  assert.equal(new Set(records.map((c) => c.id)).size, records.length);
  assert.deepEqual(records.map((c) => c.sortOrder), records.map((_, i) => i));
  assert.ok(records.every((c) => c.budgetCents === null && !c.archived && c.createdAt === '2026-01-01T00:00:00.000Z'));
});

const cat = (id, kind, sortOrder, extra = {}) => ({ id, name: id, kind, sortOrder, archived: false, ...extra });
const CATS = [
  cat('food', 'expense', 0), cat('rent', 'expense', 1), cat('pay', 'income', 2),
  cat('save', 'saving', 3), cat('old', 'expense', 4, { archived: true }),
];
const BY_ID = new Map(CATS.map((c) => [c.id, c]));
const tx = (categoryId, amountCents, date = '2026-03-10', createdAt = '2026-03-10T10:00:00Z') =>
  ({ id: `${categoryId}-${date}-${amountCents}`, categoryId, amountCents, date, createdAt });

test('sortCategories: expense, income, saving, then sort order', () => {
  const mixed = [CATS[3], CATS[2], CATS[1], CATS[0]];
  assert.deepEqual(sortCategories(mixed).map((c) => c.id), ['food', 'rent', 'pay', 'save']);
});

test('categoriesForPicker: most recently used first, archived hidden unless being edited', () => {
  const recent = [
    tx('rent', 100, '2026-03-01'),
    tx('save', 100, '2026-03-05'),
    tx('food', 100, '2026-03-05', '2026-03-05T09:00:00Z'),
    tx('food', 100, '2026-02-01'),
  ];
  const ids = categoriesForPicker(CATS, recent).map((c) => c.id);
  // save and food share a date: the one entered later (save, createdAt 10:00) comes first
  assert.deepEqual(ids, ['save', 'food', 'rent', 'pay']);
  assert.ok(categoriesForPicker(CATS, [], 'old').some((c) => c.id === 'old'));
  assert.deepEqual(categoriesForPicker(CATS, []).map((c) => c.id), ['food', 'rent', 'pay', 'save']);
});

test('summarize: income, spending, saving and left over in cents', () => {
  const s = summarize([
    tx('pay', 400000), tx('food', 8765), tx('food', 1235), tx('rent', 150000), tx('save', 50000),
  ], BY_ID);
  assert.equal(s.incomeCents, 400000);
  assert.equal(s.spentCents, 160000);
  assert.equal(s.savedCents, 50000);
  assert.equal(s.leftOverCents, 190000);
  assert.deepEqual(s.spending.map((x) => [x.categoryId, x.spentCents]), [['rent', 150000], ['food', 10000]]);
});

test('summarize: overspending gives a negative left over; empty month is all zero', () => {
  assert.equal(summarize([tx('pay', 1000), tx('food', 2501)], BY_ID).leftOverCents, -1501);
  assert.deepEqual(summarize([], BY_ID), { incomeCents: 0, spentCents: 0, savedCents: 0, leftOverCents: 0, spending: [] });
  // cents add up exactly (no floating point): 0.10 + 0.20
  assert.equal(summarize([tx('food', 10), tx('food', 20)], BY_ID).spentCents, 30);
});

test('summarize: an unknown category counts as spending', () => {
  const s = summarize([tx('missing', 500)], BY_ID);
  assert.equal(s.spentCents, 500);
  assert.equal(s.spending[0].category, null);
});

test('validateTransaction', () => {
  const ids = new Set(['food']);
  const ok = { amountCents: 1250, date: '2026-03-10', categoryId: 'food', note: '' };
  assert.equal(validateTransaction(ok, ids), null);
  assert.match(validateTransaction({ ...ok, amountCents: null }, ids), /Enter an amount/);
  assert.match(validateTransaction({ ...ok, amountCents: 0 }, ids), /more than zero/);
  assert.match(validateTransaction({ ...ok, amountCents: -5 }, ids), /more than zero/);
  assert.match(validateTransaction({ ...ok, amountCents: 1.5 }, ids), /more than zero/);
  assert.match(validateTransaction({ ...ok, date: '' }, ids), /date/);
  assert.match(validateTransaction({ ...ok, date: '2026-02-30' }, ids), /date/);
  assert.match(validateTransaction({ ...ok, categoryId: 'nope' }, ids), /category/);
  assert.match(validateTransaction({ ...ok, note: 'x'.repeat(NOTE_MAX_LENGTH + 1) }, ids), /note/);
});

test('sortTransactions: newest date first, then most recently entered', () => {
  const list = [
    tx('food', 1, '2026-03-01', '2026-03-01T08:00:00Z'),
    tx('food', 2, '2026-03-09', '2026-03-09T08:00:00Z'),
    tx('food', 3, '2026-03-09', '2026-03-09T09:00:00Z'),
  ];
  assert.deepEqual(sortTransactions(list).map((t) => t.amountCents), [3, 2, 1]);
});

test('monthRange covers every day of the month as a string range', () => {
  const [first, last] = monthRange('2026-02');
  assert.equal(first, '2026-02-01');
  for (const d of ['2026-02-01', '2026-02-28']) assert.ok(d >= first && d <= last);
  assert.ok('2026-03-01' > last && '2026-01-31' < first);
});
