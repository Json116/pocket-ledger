// Dates, records, schema/migrations, dev detection and demo data. Made-up values only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toISODate, isISODate, fromISODate, monthKey, addMonths, dayInMonth } from '../app/js/dates.js';
import { newId, stamp } from '../app/js/records.js';
import { MIGRATIONS, SCHEMA_VERSION, STORES, DB_NAME, runMigrations } from '../app/js/schema.js';
import { isLocalDev } from '../app/js/dev.js';
import { requestPersistence } from '../app/js/persist.js';
import { buildDemoData } from '../app/js/demo-data.js';
import { isCents } from '../app/js/money.js';

test('dates: ISO strings in local time', () => {
  assert.equal(toISODate(new Date(2026, 0, 5)), '2026-01-05');
  assert.equal(toISODate(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
  assert.equal(isISODate('2026-02-28'), true);
  assert.equal(isISODate('2026-02-29'), false);
  assert.equal(isISODate('2028-02-29'), true);
  assert.equal(isISODate('2026-13-01'), false);
  assert.equal(isISODate('2026-1-01'), false);
  assert.equal(fromISODate('2026-03-15').getDate(), 15);
  assert.throws(() => fromISODate('nope'));
  assert.equal(monthKey('2026-12-14'), '2026-12');
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2026-01', -1), '2025-12');
  assert.equal(addMonths('2026-03', -14), '2025-01');
  assert.equal(dayInMonth('2026-02', 31), '2026-02-28');
  assert.equal(dayInMonth('2026-04', 5), '2026-04-05');
});

test('records: ids and timestamps', () => {
  assert.notEqual(newId(), newId());
  const now = new Date('2026-01-02T03:04:05Z');
  const created = stamp({ name: 'Example' }, now);
  assert.ok(created.id);
  assert.equal(created.createdAt, '2026-01-02T03:04:05.000Z');
  assert.equal(created.updatedAt, created.createdAt);
  const later = stamp(created, new Date('2026-02-01T00:00:00Z'));
  assert.equal(later.id, created.id);
  assert.equal(later.createdAt, created.createdAt, 'createdAt kept');
  assert.equal(later.updatedAt, '2026-02-01T00:00:00.000Z');
});

// A stand-in for IndexedDB's database object that records what migrations do.
function fakeDb() {
  const stores = {};
  return {
    stores,
    createObjectStore(name, options) {
      assert.ok(!stores[name], `store ${name} created twice`);
      stores[name] = { options, indexes: {} };
      return { createIndex: (index, keyPath, opts) => { stores[name].indexes[index] = { keyPath, opts }; } };
    },
  };
}

test('schema: version equals the number of migrations', () => {
  assert.equal(DB_NAME, 'pocket-ledger');
  assert.equal(SCHEMA_VERSION, MIGRATIONS.length);
  assert.ok(SCHEMA_VERSION >= 1);
});

// A stand-in for the upgrade transaction: stores hold arrays of records; requests
// complete as soon as onsuccess is set.
function fakeUpgradeTx(records = {}, db = null) {
  const request = (result) => ({ result, set onsuccess(fn) { fn(); } });
  return {
    records,
    objectStore(name) {
      records[name] ??= [];
      return {
        count: () => request(records[name].length),
        getAll: () => request([...records[name]]),
        put: (r) => { records[name].push(r); },
        createIndex: (index, keyPath, opts) => { if (db) db.stores[name].indexes[index] = { keyPath, opts }; },
      };
    },
  };
}

test('schema: a fresh install creates every store', () => {
  const db = fakeDb();
  const tx = fakeUpgradeTx({}, db);
  runMigrations(db, tx, 0);
  assert.deepEqual(Object.keys(db.stores).sort(), Object.values(STORES).sort());
  assert.ok(db.stores.transactions.indexes.cardAccountId, 'v4: transactions by card');
  assert.equal(tx.records.categories.length, 16, '15 starter categories and Card payment');
  assert.equal(tx.records.categories.filter((c) => c.kind === 'transfer').length, 1);
  assert.deepEqual(db.stores.prices.options, { keyPath: 'ticker' });
  assert.deepEqual(db.stores.snapshots.options, { keyPath: 'date' }, 'at most one snapshot per day');
  assert.ok(db.stores.transactions.indexes.date);
  assert.ok(db.stores.balances.indexes.accountId_date);
  assert.equal(db.stores.mortgages.indexes.accountId.opts.unique, true);
});

test('schema v4: adds Card payment once, keeps existing categories', () => {
  const existing = [{ id: 'a', name: 'Example', kind: 'expense' }];
  const db = fakeDb();
  db.stores.transactions = { options: {}, indexes: {} };
  const tx = fakeUpgradeTx({ categories: [...existing] }, db);
  MIGRATIONS[3](db, tx);
  assert.equal(tx.records.categories.length, 2);
  assert.deepEqual(tx.records.categories[0], existing[0], 'existing records untouched');
  assert.deepEqual([tx.records.categories[1].name, tx.records.categories[1].kind], ['Card payment', 'transfer']);
  // Already has a transfer category (e.g. restored from a backup): nothing added.
  const again = fakeUpgradeTx({ categories: [...tx.records.categories] }, db);
  db.stores.transactions = { options: {}, indexes: {} };
  MIGRATIONS[3](db, again);
  assert.equal(again.records.categories.length, 2);
});

test('schema: already up to date runs nothing; unknown versions are refused', () => {
  const db = fakeDb();
  runMigrations(db, null, SCHEMA_VERSION);
  assert.deepEqual(db.stores, {});
  assert.throws(() => runMigrations(fakeDb(), null, 0, SCHEMA_VERSION + 1));
});

test('schema: each migration runs exactly once, in order', () => {
  const calls = [];
  const saved = [...MIGRATIONS];
  try {
    MIGRATIONS.splice(0, MIGRATIONS.length, () => calls.push(1), () => calls.push(2), () => calls.push(3));
    runMigrations(fakeDb(), null, 1, 3);
    assert.deepEqual(calls, [2, 3]);
  } finally {
    MIGRATIONS.splice(0, MIGRATIONS.length, ...saved);
  }
});

test('dev tools only on the local preview', () => {
  assert.equal(isLocalDev('127.0.0.1'), true);
  assert.equal(isLocalDev('localhost'), true);
  assert.equal(isLocalDev('json116.github.io'), false);
  assert.equal(isLocalDev('example.com'), false);
  assert.equal(isLocalDev(undefined), false);
});

test('requestPersistence', async () => {
  assert.equal(await requestPersistence(undefined), null);
  assert.equal(await requestPersistence({ persisted: async () => true, persist: async () => false }), true);
  assert.equal(await requestPersistence({ persisted: async () => false, persist: async () => true }), true);
  assert.equal(await requestPersistence({ persisted: async () => false, persist: async () => false }), false);
  assert.equal(await requestPersistence({ persist: async () => { throw new Error('x'); } }), null);
});

test('demo data: fictional, valid and consistent', () => {
  const today = new Date(2026, 11, 14);
  const demo = buildDemoData(today);
  const categoryIds = new Set(demo.categories.map((c) => c.id));
  const accountIds = new Set(demo.accounts.map((a) => a.id));

  assert.equal(new Set(demo.categories.map((c) => c.name.toLowerCase())).size, demo.categories.length, 'unique names');
  for (const c of demo.categories) {
    assert.ok(['expense', 'income', 'saving', 'transfer'].includes(c.kind));
    assert.ok(c.budgetCents === null || isCents(c.budgetCents));
    assert.ok(['indigo', 'green', 'orange', 'blue', 'purple', 'amber', 'teal', 'pink'].includes(c.color));
  }
  assert.ok(demo.transactions.length > 20);
  for (const t of demo.transactions) {
    assert.ok(isCents(t.amountCents) && t.amountCents > 0, 'positive cents');
    assert.ok(isISODate(t.date));
    assert.ok(t.date <= '2026-12-14', 'nothing in the future');
    assert.ok(t.date >= '2026-10-01', 'current and previous two months');
    assert.ok(categoryIds.has(t.categoryId));
    assert.match(t.note, /^Demo /, 'obviously fictional');
  }
  for (const a of demo.accounts) assert.match(a.name, /^Demo /);
  for (const b of demo.balances) {
    assert.ok(accountIds.has(b.accountId));
    assert.ok(isCents(b.balanceCents));
    assert.ok(isISODate(b.date) && b.date <= '2026-12-14');
  }
});

test('demo data: early in the month has no future-dated transactions', () => {
  const demo = buildDemoData(new Date(2027, 0, 2));
  assert.ok(demo.transactions.every((t) => t.date <= '2027-01-02'));
  assert.ok(demo.transactions.some((t) => t.date.startsWith('2026-11')));
});

test('schema v2: starter categories are added on a fresh install', () => {
  const tx = fakeUpgradeTx();
  runMigrations(fakeDb(), tx, 0, 2);
  const categories = tx.records.categories;
  assert.equal(categories.length, 15);
  assert.ok(categories.every((c) => c.id && c.createdAt && c.updatedAt && c.budgetCents === null && c.archived === false));
});

test('schema v2: existing categories are kept and nothing is added', () => {
  const existing = { id: 'made-up', name: 'Example', kind: 'expense' };
  const tx = fakeUpgradeTx({ categories: [existing] });
  runMigrations(fakeDb(), tx, 1, 2);
  assert.deepEqual(tx.records.categories, [existing]);
});
