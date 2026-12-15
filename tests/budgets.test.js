// Monthly budgets and managing categories (build step 5). Made-up values only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { budgetStatus, budgetGrid, barPercent, hasBudget } from '../app/js/budgets.js';
import {
  validateCategory, moveCategory, newCategoryDefaults, nextSortOrder, sortCategories, CATEGORY_ICONS,
} from '../app/js/categories.js';
import { STARTER_CATEGORIES } from '../app/js/starter-categories.js';
import { read } from './helpers.js';

test('budgetStatus: ok under 80%, warning from 80% to 100%, over above', () => {
  assert.deepEqual(budgetStatus(41200, 60000), { state: 'ok', leftCents: 18800, percentUsed: 69 });
  assert.equal(budgetStatus(47999, 60000).state, 'ok');
  assert.equal(budgetStatus(48000, 60000).state, 'warning', 'exactly 80%');
  assert.deepEqual(budgetStatus(59600, 60000), { state: 'warning', leftCents: 400, percentUsed: 99 });
  assert.deepEqual(budgetStatus(60000, 60000), { state: 'warning', leftCents: 0, percentUsed: 100 });
  assert.deepEqual(budgetStatus(60001, 60000), { state: 'over', leftCents: -1, percentUsed: 100 });
  assert.deepEqual(budgetStatus(63600, 60000), { state: 'over', leftCents: -3600, percentUsed: 106 });
  assert.deepEqual(budgetStatus(0, 60000), { state: 'ok', leftCents: 60000, percentUsed: 0 });
});

test('budgetStatus: no budget', () => {
  for (const b of [null, undefined, 0]) assert.deepEqual(budgetStatus(500, b), { state: 'none', leftCents: null, percentUsed: null });
});

test('barPercent: clamped to 0-100', () => {
  assert.equal(barPercent(30000, 60000), 50);
  assert.equal(barPercent(90000, 60000), 100);
  assert.equal(barPercent(0, 60000), 0);
  assert.equal(barPercent(500, null), 0);
});

const cat = (id, kind, sortOrder, extra = {}) => ({ id, name: id, kind, sortOrder, archived: false, budgetCents: null, ...extra });
const tx = (categoryId, amountCents) => ({ id: `${categoryId}-${amountCents}`, categoryId, amountCents, date: '2026-03-10' });

test('hasBudget: active expense categories with a budget only', () => {
  assert.equal(hasBudget(cat('a', 'expense', 0, { budgetCents: 100 })), true);
  assert.equal(hasBudget(cat('a', 'expense', 0)), false);
  assert.equal(hasBudget(cat('a', 'expense', 0, { budgetCents: 100, archived: true })), false);
  assert.equal(hasBudget(cat('a', 'income', 0, { budgetCents: 100 })), false);
});

test('budgetGrid: tiles for budgeted categories, everything else Unbudgeted', () => {
  const categories = [
    cat('rent', 'expense', 1, { budgetCents: 150000 }),
    cat('food', 'expense', 0, { budgetCents: 60000 }),
    cat('fun', 'expense', 2),                                   // no budget
    cat('old', 'expense', 3, { budgetCents: 9000, archived: true }), // archived
    cat('pay', 'income', 4),
    cat('save', 'saving', 5),
  ];
  const grid = budgetGrid(categories, [
    tx('food', 41200), tx('rent', 150000), tx('fun', 3000), tx('old', 2000), tx('gone', 1000),
    tx('pay', 400000), tx('save', 50000),
  ]);
  assert.deepEqual(grid.tiles.map((t) => [t.category.id, t.spentCents, t.status.state]),
    [['food', 41200, 'ok'], ['rent', 150000, 'warning']]);
  assert.equal(grid.unbudgeted.spentCents, 6000, 'no budget + archived + unknown category');
  assert.deepEqual([...grid.unbudgeted.categoryIds].sort(), ['fun', 'gone', 'old']);
  assert.equal(grid.totalBudgetCents, 210000);
  assert.equal(grid.spentCents, 197200, 'all spending, not income or saving');
  assert.deepEqual(grid.status, { state: 'warning', leftCents: 12800, percentUsed: 94 });
});

test('budgetGrid: budgeted category with no spending still has a tile; no budgets at all', () => {
  const grid = budgetGrid([cat('food', 'expense', 0, { budgetCents: 60000 })], []);
  assert.deepEqual(grid.tiles.map((t) => [t.spentCents, t.status.leftCents]), [[0, 60000]]);
  assert.equal(grid.unbudgeted.spentCents, 0);
  const none = budgetGrid([cat('food', 'expense', 0)], [tx('food', 500)]);
  assert.deepEqual(none.tiles, []);
  assert.equal(none.totalBudgetCents, 0);
  assert.equal(none.status.state, 'none');
  assert.equal(none.unbudgeted.spentCents, 500);
});

const valid = { name: 'Pets', kind: 'expense', budgetCents: null, color: 'teal', icon: 'heart' };

test('validateCategory: names are required, short and unique (case ignored)', () => {
  const others = [cat('Groceries', 'expense', 0)];
  assert.equal(validateCategory(valid, others), null);
  assert.equal(validateCategory({ ...valid, name: '  ' }, others).field, 'name');
  assert.equal(validateCategory({ ...valid, name: 'x'.repeat(41) }, others).field, 'name');
  assert.match(validateCategory({ ...valid, name: ' groceries ' }, others).message, /already a category called “groceries”/);
});

test('validateCategory: budgets', () => {
  assert.equal(validateCategory({ ...valid, budgetCents: 25000 }, []), null);
  for (const b of [0, -100, undefined, 1.5]) assert.equal(validateCategory({ ...valid, budgetCents: b }, []).field, 'budget', String(b));
  assert.equal(validateCategory({ ...valid, kind: 'income', budgetCents: 100 }, []).field, 'budget');
  assert.equal(validateCategory({ ...valid, kind: 'income' }, []), null);
});

test('validateCategory: kind, colour and icon from the fixed sets', () => {
  assert.equal(validateCategory({ ...valid, kind: 'other' }, []).field, 'kind');
  assert.equal(validateCategory({ ...valid, color: 'red' }, []).field, 'color');
  assert.equal(validateCategory({ ...valid, icon: 'rocket' }, []).field, 'icon');
});

test('category icons: every one is in the sprite, including all starter icons', () => {
  const sprite = read('app/icons/icons.svg');
  for (const icon of CATEGORY_ICONS) assert.match(sprite, new RegExp(`<symbol id="${icon}"`), icon);
  for (const [, , , icon] of STARTER_CATEGORIES) assert.ok(CATEGORY_ICONS.includes(icon), icon);
});

test('moveCategory: swaps with the neighbour of the same kind, keeping other kinds', () => {
  const categories = [
    cat('a', 'expense', 0), cat('b', 'expense', 1), cat('c', 'expense', 2),
    cat('pay', 'income', 3), cat('x', 'expense', 4, { archived: true }),
  ];
  const changed = moveCategory(categories, 'c', -1);
  assert.deepEqual(changed.map((c) => [c.id, c.sortOrder]), [['c', 1], ['b', 2]]);
  const after = categories.map((c) => changed.find((x) => x.id === c.id) ?? c);
  assert.deepEqual(sortCategories(after).map((c) => c.id), ['a', 'c', 'b', 'x', 'pay']);
  assert.deepEqual(moveCategory(categories, 'a', -1), [], 'already first');
  assert.deepEqual(moveCategory(categories, 'c', 1), [], 'already last (archived ones do not count)');
  assert.deepEqual(moveCategory(categories, 'pay', 1), [], 'only one income category');
  assert.deepEqual(moveCategory(categories, 'x', -1), [], 'archived ones do not move');
  assert.deepEqual(moveCategory(categories, 'nope', 1), []);
});

test('moveCategory: renumbers when sort orders collide', () => {
  const categories = [cat('a', 'expense', 0), cat('b', 'expense', 0), cat('c', 'expense', 0)];
  const order = sortCategories(categories).map((c) => c.id); // a, b, c (by name)
  const changed = moveCategory(categories, order[2], -1);
  const after = categories.map((c) => changed.find((x) => x.id === c.id) ?? c);
  assert.deepEqual(sortCategories(after).map((c) => c.id), ['a', 'c', 'b']);
});

test('new category defaults: least used colour, after every other category', () => {
  const categories = ['indigo', 'green', 'orange', 'blue', 'purple', 'amber', 'pink']
    .map((color, i) => cat(`c${i}`, 'expense', i, { color }));
  assert.equal(newCategoryDefaults(categories).color, 'teal');
  assert.equal(newCategoryDefaults([]).color, 'indigo');
  assert.deepEqual({ ...newCategoryDefaults([]), color: null }, { name: '', kind: 'expense', budgetCents: null, color: null, icon: 'ellipsis', archived: false });
  assert.equal(nextSortOrder(categories), 7);
  assert.equal(nextSortOrder([]), 0);
});
