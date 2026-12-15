// Recurring items (build step 8): dates, catch-up, never twice, upcoming. Made-up values.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  nextOccurrence, dueDates, firstOnOrAfter, upcoming, catchUpOps, recurringTransactionId,
  validateRecurring, FREQUENCIES,
} from '../app/js/recurring.js';
import { addDays, dayOfMonth } from '../app/js/dates.js';
import { validateBackup, buildBackup } from '../app/js/backup.js';
import { buildDemoData } from '../app/js/demo-data.js';
import { SCHEMA_VERSION } from '../app/js/schema.js';
import { parseRoute, tabFor } from '../app/js/route.js';

const item = (extra = {}) => ({
  id: 'r1', name: 'Example rent', amountCents: 120000, categoryId: 'c1',
  frequency: 'monthly', nextDueDate: '2026-01-01', startDate: '2026-01-01', active: true, ...extra,
});

test('nextOccurrence: weekly, every two weeks, monthly, yearly', () => {
  assert.equal(nextOccurrence('2026-12-28', 'weekly'), '2027-01-04');
  assert.equal(nextOccurrence('2026-12-28', 'biweekly'), '2027-01-11');
  assert.equal(nextOccurrence('2026-01-15', 'monthly'), '2026-02-15');
  assert.equal(nextOccurrence('2026-12-15', 'monthly'), '2027-01-15');
  assert.equal(nextOccurrence('2026-06-30', 'yearly'), '2027-06-30');
  assert.throws(() => nextOccurrence('2026-01-01', 'daily'));
});

test('nextOccurrence: month ends keep their day (no drift)', () => {
  const anchor = '2026-01-31';
  let date = anchor;
  const seen = [];
  for (let i = 0; i < 4; i += 1) { date = nextOccurrence(date, 'monthly', anchor); seen.push(date); }
  assert.deepEqual(seen, ['2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31']);
  assert.equal(nextOccurrence('2028-02-29', 'yearly', '2028-02-29'), '2029-02-28');
  assert.equal(nextOccurrence('2031-02-28', 'yearly', '2028-02-29'), '2032-02-29', 'back to the 29th in a leap year');
});

test('dueDates: catches up every missed date, including today', () => {
  const { dates, nextDueDate } = dueDates(item(), '2026-04-01');
  assert.deepEqual(dates, ['2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01']);
  assert.equal(nextDueDate, '2026-05-01');
  assert.deepEqual(dueDates(item(), '2025-12-31'), { dates: [], nextDueDate: '2026-01-01' }, 'not due yet');
  assert.deepEqual(dueDates(item({ active: false }), '2026-04-01').dates, [], 'paused items are never due');
  const weekly = dueDates(item({ frequency: 'weekly' }), '2026-01-29');
  assert.deepEqual(weekly.dates, ['2026-01-01', '2026-01-08', '2026-01-15', '2026-01-22', '2026-01-29']);
});

test('catch-up never creates the same transaction twice', () => {
  const first = catchUpOps([item()], '2026-02-15');
  assert.equal(first.created, 2);
  const adds = first.ops.filter((op) => op.add);
  assert.deepEqual(adds.map((op) => op.add.id), [recurringTransactionId('r1', '2026-01-01'), recurringTransactionId('r1', '2026-02-01')]);
  assert.ok(first.ops.every((op) => op.add || op.put), 'transactions are only ever added, never overwritten');
  const tx = adds[0].add;
  assert.deepEqual({ ...tx, id: null }, { id: null, date: '2026-01-01', amountCents: 120000, categoryId: 'c1', note: 'Example rent', recurringId: 'r1', cardAccountId: null });
  const moved = first.ops.find((op) => op.put).put;
  assert.equal(moved.nextDueDate, '2026-03-01');

  // Opening the app again the same day (with the moved date): nothing more.
  assert.deepEqual(catchUpOps([moved], '2026-02-15'), { ops: [], created: 0 });
  // Even if the same catch-up ran twice (e.g. two windows), ids are identical, and
  // "add" ops never replace an existing transaction.
  assert.deepEqual(catchUpOps([item()], '2026-02-15').ops.filter((op) => op.add).map((op) => op.add.id), adds.map((op) => op.add.id));
});

test('catch-up: several items, nothing due = no changes', () => {
  const { ops, created } = catchUpOps([
    item(), item({ id: 'r2', frequency: 'weekly', nextDueDate: '2026-01-10', startDate: '2026-01-10' }),
    item({ id: 'r3', nextDueDate: '2027-01-01' }),
  ], '2026-01-20');
  assert.equal(created, 3);
  assert.equal(ops.filter((op) => op.put).length, 2, 'only due items change');
});

test('firstOnOrAfter: resuming skips dates missed while paused', () => {
  assert.equal(firstOnOrAfter(item(), '2026-04-15'), '2026-05-01');
  assert.equal(firstOnOrAfter(item(), '2026-05-01'), '2026-05-01');
  assert.equal(firstOnOrAfter(item({ nextDueDate: '2026-09-01' }), '2026-04-15'), '2026-09-01');
});

test('upcoming: next 30 days after today, soonest first, active only', () => {
  const today = '2026-03-10';
  const list = upcoming([
    item({ nextDueDate: '2026-04-01' }),
    item({ id: 'w', name: 'Example weekly', frequency: 'weekly', nextDueDate: '2026-03-12', startDate: '2026-03-12' }),
    item({ id: 'p', active: false, nextDueDate: '2026-03-15' }),
    item({ id: 'later', nextDueDate: '2026-05-01' }),
  ], today);
  assert.deepEqual(list.map((u) => `${u.item.id} ${u.date}`), [
    'w 2026-03-12', 'w 2026-03-19', 'w 2026-03-26', 'r1 2026-04-01', 'w 2026-04-02', 'w 2026-04-09',
  ]);
  assert.ok(list.every((u) => u.date > today && u.date <= addDays(today, 30)));
});

test('validateRecurring', () => {
  const ids = new Set(['c1']);
  const ok = item();
  assert.equal(validateRecurring(ok, ids), null);
  assert.equal(validateRecurring({ ...ok, name: ' ' }, ids).field, 'name');
  assert.equal(validateRecurring({ ...ok, amountCents: null }, ids).field, 'amount');
  assert.equal(validateRecurring({ ...ok, amountCents: 0 }, ids).field, 'amount');
  assert.equal(validateRecurring({ ...ok, categoryId: 'x' }, ids).field, 'category');
  assert.equal(validateRecurring({ ...ok, frequency: 'daily' }, ids).field, 'frequency');
  assert.equal(validateRecurring({ ...ok, nextDueDate: '2026-02-30' }, ids).field, 'date');
  assert.deepEqual(FREQUENCIES, ['weekly', 'biweekly', 'monthly', 'yearly']);
});

test('backups check recurring items', () => {
  const demo = buildDemoData(new Date(2026, 2, 15));
  const backup = () => JSON.parse(JSON.stringify(buildBackup(demo, { currency: 'USD' }, { schemaVersion: SCHEMA_VERSION })));
  assert.equal(validateBackup(backup()).ok, true);
  for (const [change, pattern] of [
    [(b) => { b.data.recurring[0].frequency = 'daily'; }, /unknown frequency/],
    [(b) => { b.data.recurring[0].amountCents = 0; }, /invalid amount/],
    [(b) => { b.data.recurring[0].categoryId = 'gone'; }, /category that isn’t in the backup/],
    [(b) => { b.data.recurring[0].nextDueDate = 'soon'; }, /invalid date/],
    [(b) => { b.data.recurring.splice(0, 1); }, /recurring item that isn’t in the backup/],
  ]) {
    const b = backup();
    change(b);
    const result = validateBackup(b);
    assert.ok(!result.ok && result.errors.some((e) => pattern.test(e)), `${pattern}: ${result.errors}`);
  }
});

test('demo data: recurring items match their transactions and are not due', () => {
  const today = '2026-03-15';
  const demo = buildDemoData(new Date(2026, 2, 15));
  assert.equal(demo.recurring.length, 3);
  for (const r of demo.recurring) {
    assert.match(r.name, /^Demo /);
    assert.ok(r.nextDueDate > today, 'nothing to catch up when demo data loads');
    if (r.frequency === 'monthly') {
      const marked = demo.transactions.filter((t) => t.recurringId === r.id);
      assert.ok(marked.length >= 2);
      for (const t of marked) {
        assert.equal(t.id, recurringTransactionId(r.id, t.date));
        assert.equal(dayOfMonth(t.date), dayOfMonth(r.nextDueDate));
      }
    }
  }
  assert.equal(catchUpOps(demo.recurring, today).created, 0);
});

test('Recurring is a screen under the Budget tab', () => {
  assert.equal(parseRoute('#/recurring'), 'recurring');
  assert.equal(tabFor('recurring'), 'budget');
});
