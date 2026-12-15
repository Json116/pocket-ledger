// Net worth and growth chart points (build step 14). All figures are made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { netWorth, snapshotRecord, rangeStart, rangePoints } from '../app/js/snapshots.js';

const summary = (id, type, balanceCents, archived = false) => ({ account: { id, type, archived }, balanceCents });
const row = (accountId, valueCents) => ({ holding: { accountId }, valueCents });

test('net worth: accounts, plus holdings in no account, minus debts; nothing counted twice', () => {
  const summaries = [
    summary('chk', 'checking', 500000),
    summary('ira', 'retirement', 300000),      // balance comes from its holding below
    summary('old', 'savings', 99999, true),    // archived: left out
    summary('loan', 'loan', 200000),
    summary('card', 'credit card', 50000),
  ];
  const rows = [row('ira', 300000), row(null, 120000), row('old', 1000), row('gone', 2000)];
  assert.deepEqual(netWorth(summaries, rows), {
    assetsCents: 500000 + 300000 + 120000 + 1000 + 2000,
    liabilitiesCents: 250000,
    netWorthCents: 923000 - 250000,
  });
  assert.deepEqual(netWorth([], []), { assetsCents: 0, liabilitiesCents: 0, netWorthCents: 0 });
});

test('snapshot record', () => {
  assert.deepEqual(
    snapshotRecord('2026-12-15', { assetsCents: 10, liabilitiesCents: 4, netWorthCents: 6 }, { valueCents: 3, costBasisCents: 2 }),
    { date: '2026-12-15', netWorthCents: 6, assetsCents: 10, liabilitiesCents: 4, portfolioCents: 3, investedCents: 2 },
  );
});

test('range starts, with month ends clamped', () => {
  assert.equal(rangeStart('1M', '2026-12-15'), '2026-11-15');
  assert.equal(rangeStart('3M', '2026-12-15'), '2026-09-15');
  assert.equal(rangeStart('1Y', '2026-12-15'), '2025-12-15');
  assert.equal(rangeStart('1M', '2026-03-31'), '2026-02-28');
  assert.equal(rangeStart('1Y', '2028-02-29'), '2027-02-28');
  assert.equal(rangeStart('All', '2026-12-15'), null);
});

test('range points: oldest first, spaced by date, from the first snapshot shown', () => {
  const snaps = [
    { date: '2026-12-15', portfolioCents: 4 },
    { date: '2026-10-01', portfolioCents: 1 },
    { date: '2026-12-05', portfolioCents: 3 },
    { date: '2026-11-25', portfolioCents: 2 },
    { date: '2026-12-16', portfolioCents: 9 }, // after today: ignored
  ];
  const month = rangePoints(snaps, '1M', '2026-12-15');
  assert.deepEqual(month.map((p) => [p.date, Number(p.x.toFixed(3))]), [['2026-11-25', 0], ['2026-12-05', 0.5], ['2026-12-15', 1]]);
  assert.equal(rangePoints(snaps, 'All', '2026-12-15').length, 4);
  assert.deepEqual(rangePoints([{ date: '2026-12-15' }], '1M', '2026-12-15').map((p) => p.x), [1]);
  assert.deepEqual(rangePoints([], '1M', '2026-12-15'), []);
});

test('demo snapshots are one per day before today, and backups check their amounts', async () => {
  const { buildDemoData } = await import('../app/js/demo-data.js');
  const { buildBackup, validateBackup } = await import('../app/js/backup.js');
  const demo = buildDemoData(new Date(2026, 11, 15));
  const dates = demo.snapshots.map((s) => s.date);
  assert.ok(dates.length > 30);
  assert.equal(new Set(dates).size, dates.length);
  assert.ok(dates.every((d) => d < '2026-12-15'));
  assert.ok(demo.snapshots.every((s) => s.netWorthCents === s.assetsCents - s.liabilitiesCents));
  const backup = JSON.parse(JSON.stringify(buildBackup(demo, {}, { schemaVersion: 4, now: new Date(2026, 11, 15) })));
  assert.equal(validateBackup(backup, { schemaVersion: 4 }).ok, true);
  backup.data.snapshots[2].portfolioCents = 12.5;
  assert.ok(validateBackup(backup, { schemaVersion: 4 }).errors.some((e) => e.startsWith('Snapshot 3')));
});
