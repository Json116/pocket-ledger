// Credit cards (build step 11a): "Paid with", card payments, card balances. Made-up values.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardBalance, lastCardUsed, validateCard, cardChoices, cardPaymentCategory } from '../app/js/cards.js';
import { summarize, transactionRecord } from '../app/js/transactions.js';
import { categoriesForPicker, sortCategories } from '../app/js/categories.js';
import { accountSummaries, groupTotals } from '../app/js/accounts.js';
import { budgetGrid } from '../app/js/budgets.js';
import { monthlyTotals } from '../app/js/budget-charts.js';
import { recurringTransaction } from '../app/js/recurring.js';
import { buildBackup, validateBackup } from '../app/js/backup.js';

const cats = [
  { id: 'food', name: 'Food', kind: 'expense', budgetCents: 10000, sortOrder: 0 },
  { id: 'pay', name: 'Pay', kind: 'income', sortOrder: 0 },
  { id: 'cardpay', name: 'Card payment', kind: 'transfer', sortOrder: 0 },
];
const byId = new Map(cats.map((c) => [c.id, c]));
const tx = (id, categoryId, amountCents, date, cardAccountId = null, createdAt = '') => ({ id, categoryId, amountCents, date, cardAccountId, createdAt, note: '' });

test('card balance: statement, plus purchases and minus payments after it', () => {
  const statements = [{ date: '2026-03-01', balanceCents: 41200 }, { date: '2026-02-01', balanceCents: 99999 }];
  const list = [
    tx('a', 'food', 5000, '2026-03-01', 'v'),   // on the statement date: already in the statement
    tx('b', 'food', 12340, '2026-03-04', 'v'),
    tx('c', 'food', 6300, '2026-03-09', 'v'),
    tx('d', 'cardpay', 20000, '2026-03-10', 'v'),
    tx('e', 'pay', 777, '2026-03-11', 'v'),      // not an expense or payment: ignored
    tx('f', 'food', 1000, '2026-03-20', 'v'),    // in the future: not yet
  ];
  const card = cardBalance(statements, list, byId, '2026-03-15');
  assert.equal(card.statement.balanceCents, 41200);
  assert.equal(card.purchasesCents, 18640);
  assert.equal(card.paymentsCents, 20000);
  assert.equal(card.balanceCents, 41200 + 18640 - 20000);
  assert.deepEqual(card.activity.map((t) => t.id), ['d', 'c', 'b'], 'newest first');
  // No statement yet: from zero. Paying more than owed gives a credit (negative).
  const fresh = cardBalance([], [tx('g', 'food', 500, '2026-03-01', 'v'), tx('h', 'cardpay', 800, '2026-03-02', 'v')], byId, '2026-03-15');
  assert.equal(fresh.balanceCents, -300);
  assert.equal(fresh.statement, null);
});

test('card payments are not spending, income or saving', () => {
  const list = [tx('a', 'food', 5000, '2026-03-04', 'v'), tx('b', 'cardpay', 20000, '2026-03-05', 'v'), tx('c', 'pay', 100000, '2026-03-01')];
  const s = summarize(list, byId);
  assert.deepEqual([s.incomeCents, s.spentCents, s.savedCents, s.leftOverCents], [100000, 5000, 0, 95000]);
  assert.deepEqual(s.spending.map((x) => x.categoryId), ['food']);
  assert.equal(budgetGrid(cats, list).spentCents, 5000);
  assert.deepEqual(monthlyTotals(list, byId, ['2026-03']), [{ month: '2026-03', incomeCents: 100000, spentCents: 5000 }]);
});

test('Paid with starts with the card used for the latest expense', () => {
  const cardIds = new Set(['v', 'm']);
  const list = [
    tx('a', 'food', 1, '2026-03-01', 'v'), tx('b', 'food', 1, '2026-03-05', 'm', '2'),
    tx('c', 'food', 1, '2026-03-05', null, '1'), tx('d', 'cardpay', 1, '2026-03-09', 'v'),
  ];
  assert.equal(lastCardUsed(list, byId, cardIds), 'm', 'card payments are not expenses');
  assert.equal(lastCardUsed([...list, tx('e', 'food', 1, '2026-03-06')], byId, cardIds), null, 'Not a card');
  assert.equal(lastCardUsed(list, byId, new Set(['v'])), null, 'a card that is gone');
  assert.equal(lastCardUsed([], byId, cardIds), null);
});

test('validation: payments need a card; only expenses can have one', () => {
  const cardIds = new Set(['v']);
  assert.equal(validateCard('v', 'transfer', cardIds), null);
  assert.match(validateCard(null, 'transfer', cardIds), /card you paid/);
  assert.match(validateCard('gone', 'transfer', cardIds), /card you paid/);
  assert.equal(validateCard(null, 'expense', cardIds), null);
  assert.equal(validateCard('v', 'expense', cardIds), null);
  assert.match(validateCard('v', 'income', cardIds), /Only expenses/);
  assert.match(validateCard('gone', 'expense', cardIds), /Choose a card/);
});

test('card choices and the category picker', () => {
  const accounts = [
    { id: 'v', type: 'credit card', archived: false }, { id: 'x', type: 'credit card', archived: true },
    { id: 's', type: 'savings', archived: false },
  ];
  assert.deepEqual(cardChoices(accounts).map((a) => a.id), ['v']);
  assert.deepEqual(cardChoices(accounts, 'x').map((a) => a.id), ['v', 'x']);
  assert.ok(!categoriesForPicker(cats, [], null, { hasCards: false }).some((c) => c.kind === 'transfer'));
  assert.ok(categoriesForPicker(cats, [], null, { hasCards: true }).some((c) => c.kind === 'transfer'));
  assert.equal(sortCategories(cats).at(-1).kind, 'transfer', 'listed last');
  const category = cardPaymentCategory(new Date(2026, 0, 1));
  assert.deepEqual([category.name, category.kind, category.icon, category.budgetCents], ['Card payment', 'transfer', 'credit-card', null]);
});

test('accounts: a card’s balance includes activity since its statement', () => {
  const accounts = [{ id: 'v', name: 'Test card', type: 'credit card', sortOrder: 0, archived: false }];
  const balances = [{ id: 'b1', accountId: 'v', date: '2026-01-01', balanceCents: 10000 }];
  const list = [tx('a', 'food', 2500, '2026-02-01', 'v'), tx('b', 'cardpay', 10000, '2026-02-02', 'v')];
  const [summary] = accountSummaries(accounts, balances, '2026-02-15', [], { transactions: list, categoriesById: byId });
  assert.equal(summary.balanceCents, 2500);
  assert.equal(summary.date, '2026-01-01', 'the statement date');
  assert.equal(summary.staleDays, 45);
  assert.deepEqual(groupTotals([summary]), { assetsCents: 0, liabilitiesCents: 2500 });
  // A card with only purchases (no statement yet) still has a balance.
  const [noStatement] = accountSummaries(accounts, [], '2026-02-15', [], { transactions: list, categoriesById: byId });
  assert.equal(noStatement.balanceCents, -7500);
});

test('recurring items carry their card to the transactions they create', () => {
  const item = { id: 'r', amountCents: 1599, categoryId: 'food', name: 'Example streaming', cardAccountId: 'v' };
  assert.equal(recurringTransaction(item, '2026-03-08').cardAccountId, 'v');
  assert.equal(recurringTransaction({ ...item, cardAccountId: undefined }, '2026-03-08').cardAccountId, null);
});

test('backups check that cards exist', () => {
  const data = {
    categories: cats.map((c) => ({ ...c, budgetCents: c.budgetCents ?? null, color: 'indigo', icon: 'ellipsis', archived: false })),
    accounts: [{ id: 'v', name: 'Test card', type: 'credit card', sortOrder: 0, archived: false }],
    transactions: [tx('a', 'food', 100, '2026-03-01', 'v'), tx('b', 'food', 100, '2026-03-01', 'gone')],
  };
  const backup = JSON.parse(JSON.stringify(buildBackup(data, {}, { schemaVersion: 4, now: new Date(2026, 2, 2) })));
  const { ok, errors } = validateBackup(backup, { schemaVersion: 4 });
  assert.equal(ok, false);
  assert.deepEqual(errors, ['Transaction 2 was paid with a card that isn’t in the backup.']);
});

test('importing a backup from before card payments adds the Card payment category', async () => {
  const { replaceOps } = await import('../app/js/backup-store.js');
  const old = { settings: { currency: 'USD' }, data: { categories: [{ id: 'food', name: 'Food', kind: 'expense' }] } };
  const added = replaceOps(old, {}).filter((op) => op.store === 'categories' && op.put && !op.restore);
  assert.deepEqual(added.map((op) => [op.put.name, op.put.kind]), [['Card payment', 'transfer']]);
  const current = { settings: { currency: 'USD' }, data: { categories: [{ id: 'cp', name: 'Card payment', kind: 'transfer' }] } };
  assert.equal(replaceOps(current, {}).filter((op) => op.store === 'categories' && op.put && !op.restore).length, 0);
});

test('a saved transaction keeps its card', () => {
  const record = transactionRecord({ id: 'a', amountCents: 100, date: '2026-03-01', categoryId: 'food', note: ' Example ', cardAccountId: 'v' });
  assert.equal(record.cardAccountId, 'v');
  assert.equal(record.note, 'Example');
  assert.equal(transactionRecord({ id: 'b', amountCents: 1, date: '2026-03-01', categoryId: 'food' }).cardAccountId, null);
});
