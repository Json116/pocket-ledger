// Backups (build step 6): format, validation, export -> import round trip, CSV and the
// reminder. Made-up values only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBackup, validateBackup, parseBackup, backupSummary, backupCounts, backupFileName, csvFileName,
  transactionsCsv, csvField, reminderText, BACKUP_STORES, BACKUP_FORMAT_VERSION,
} from '../app/js/backup.js';
import { replaceOps } from '../app/js/backup-store.js';
import { buildDemoData } from '../app/js/demo-data.js';
import { STORES, SCHEMA_VERSION } from '../app/js/schema.js';
import { daysBetween, formatDateLong } from '../app/js/dates.js';
import { stamp } from '../app/js/records.js';

const NOW = new Date('2026-03-04T12:00:00Z');
const SETTINGS = { id: 'settings', currency: 'USD', finnhubApiKey: 'made-up-key-123', lastExportDate: '2026-02-01', schemaVersion: SCHEMA_VERSION };

/** Fictional demo data with timestamps, as it is stored. */
function sampleData() {
  const demo = buildDemoData(new Date(2026, 2, 4));
  const at = new Date('2026-03-01T09:30:00Z');
  const data = {};
  for (const [name, records] of Object.entries(demo)) data[name] = records.map((r) => stamp(r, at));
  data.snapshots = [{ date: '2026-03-01', netWorthCents: 123456, updatedAt: at.toISOString() }];
  return data;
}

const roundTrip = (backup) => parseBackup(JSON.stringify(backup));

test('export -> import produces identical data', () => {
  const data = sampleData();
  const result = roundTrip(buildBackup(data, SETTINGS, { schemaVersion: SCHEMA_VERSION, now: NOW }));
  assert.equal(result.ok, true, result.errors?.join('\n'));
  for (const name of BACKUP_STORES) assert.deepEqual(result.backup.data[name], data[name] ?? [], name);
});

test('restoring writes every record exactly as saved, after clearing, and keeps device settings', () => {
  const data = sampleData();
  const backup = buildBackup(data, { ...SETTINGS, currency: 'USD' }, { schemaVersion: SCHEMA_VERSION, now: NOW });
  const ops = replaceOps(backup, SETTINGS);
  const firstPut = ops.findIndex((op) => op.put);
  assert.ok(ops.slice(0, firstPut).every((op) => op.clear), 'clears come first');
  assert.deepEqual(ops.filter((op) => op.clear).map((op) => op.store).sort(), [...BACKUP_STORES].sort());
  for (const name of BACKUP_STORES) {
    const puts = ops.filter((op) => op.store === name && op.put);
    assert.ok(puts.every((op) => op.restore === true), `${name} restored exactly`);
    assert.deepEqual(puts.map((op) => op.put), data[name] ?? [], name);
  }
  const settingsOp = ops.find((op) => op.store === STORES.settings);
  assert.equal(settingsOp.put.finnhubApiKey, 'made-up-key-123', 'this device keeps its own API key');
  assert.equal(settingsOp.put.lastExportDate, '2026-02-01');
  assert.ok(!ops.some((op) => op.store === STORES.prices || op.store === STORES.importUndo), 'price cache and undo copy untouched');
});

test('backups never include the API key or the price cache', () => {
  const backup = buildBackup({ ...sampleData(), prices: [{ ticker: 'XMPL', priceCents: 100 }] }, SETTINGS, { schemaVersion: SCHEMA_VERSION, now: NOW });
  const text = JSON.stringify(backup);
  assert.doesNotMatch(text, /made-up-key-123|finnhub/i);
  assert.equal(backup.data.prices, undefined);
  assert.deepEqual(backup.settings, { currency: 'USD' });
  assert.equal(backup.formatVersion, BACKUP_FORMAT_VERSION);
  assert.equal(backup.schemaVersion, SCHEMA_VERSION);
  assert.equal(backup.exportedAt, '2026-03-04T12:00:00.000Z');
});

test('file names', () => {
  assert.equal(backupFileName('2026-03-04'), 'pocket-ledger-backup-2026-03-04.json');
  assert.equal(csvFileName('2026-03-04'), 'pocket-ledger-transactions-2026-03-04.csv');
});

test('summary and counts', () => {
  const backup = buildBackup(sampleData(), SETTINGS, { schemaVersion: SCHEMA_VERSION, now: NOW });
  const counts = backupCounts(backup);
  assert.equal(counts.accounts, 6);
  assert.equal(counts.holdings, 0);
  assert.equal(backupSummary(backup), `Backup from Mar 4, 2026: ${counts.transactions} transactions, 6 accounts, 0 holdings`);
});

function validBackup() {
  return JSON.parse(JSON.stringify(buildBackup(sampleData(), SETTINGS, { schemaVersion: SCHEMA_VERSION, now: NOW })));
}

function expectInvalid(change, pattern) {
  const backup = validBackup();
  change(backup);
  const result = validateBackup(backup);
  assert.equal(result.ok, false, `expected ${pattern}`);
  assert.ok(result.errors.some((e) => pattern.test(e)), `${pattern} not in ${JSON.stringify(result.errors)}`);
}

test('validation: not a backup, newer format, damaged file', () => {
  assert.match(parseBackup('').errors[0], /empty/);
  assert.match(parseBackup('{"a":').errors[0], /valid JSON/);
  assert.match(parseBackup('[1,2]').errors[0], /isn’t a Pocket Ledger backup/);
  assert.match(parseBackup('{"format":"other"}').errors[0], /isn’t a Pocket Ledger backup/);
  expectInvalid((b) => { b.formatVersion = BACKUP_FORMAT_VERSION + 1; }, /newer version of the app/);
  expectInvalid((b) => { delete b.exportedAt; }, /date is missing/);
  expectInvalid((b) => { b.settings.currency = 'dollars'; }, /settings/);
  expectInvalid((b) => { b.data = null; }, /no data section/);
  expectInvalid((b) => { b.data.transactions = 'lots'; }, /transactions list is damaged/);
});

test('validation: records', () => {
  expectInvalid((b) => { b.data.transactions[0].id = ''; }, /Transaction 1 has no valid id/);
  expectInvalid((b) => { b.data.transactions[1].id = b.data.transactions[0].id; }, /Transaction 2 appears twice/);
  expectInvalid((b) => { b.data.transactions[0].amountCents = 12.5; }, /Transaction 1 has an invalid amount/);
  expectInvalid((b) => { b.data.transactions[0].amountCents = -100; }, /invalid amount/);
  expectInvalid((b) => { b.data.transactions[0].date = '2026-02-30'; }, /invalid date/);
  expectInvalid((b) => { b.data.transactions[0].categoryId = 'missing'; }, /category that isn’t in the backup/);
  expectInvalid((b) => { b.data.transactions[0].recurringId = 'missing'; }, /recurring item that isn’t in the backup/);
  expectInvalid((b) => { b.data.categories[1].name = b.data.categories[0].name.toUpperCase(); }, /used twice/);
  expectInvalid((b) => { b.data.categories[0].kind = 'other'; }, /unknown type/);
  expectInvalid((b) => { b.data.categories[0].color = 'red'; }, /unknown colour/);
  expectInvalid((b) => { b.data.categories[0].icon = 'rocket'; }, /unknown icon/);
  expectInvalid((b) => { b.data.categories[0].budgetCents = 0; }, /invalid budget/);
  expectInvalid((b) => { b.data.balances[0].accountId = 'missing'; }, /account that isn’t in the backup/);
  expectInvalid((b) => { b.data.balances[0].balanceCents = '100'; }, /invalid balance/);
  expectInvalid((b) => { b.data.snapshots[0].date = 'yesterday'; }, /Snapshot 1 has no valid date/);
  expectInvalid((b) => { b.data.trades = [{ id: 't1', holdingId: 'missing' }]; }, /holding that isn’t in the backup/);
});

test('validation: lists every problem (up to 10)', () => {
  const backup = validBackup();
  for (const t of backup.data.transactions) t.amountCents = 0;
  const { ok, errors } = validateBackup(backup);
  assert.equal(ok, false);
  assert.equal(errors.length, 11);
  assert.equal(errors.at(-1), 'And more problems…');
});

test('validation: empty stores may be left out; an empty app is a valid backup', () => {
  const backup = validBackup();
  delete backup.data.trades;
  assert.equal(validateBackup(backup).ok, true);
  const empty = buildBackup({}, SETTINGS, { schemaVersion: SCHEMA_VERSION, now: NOW });
  assert.equal(roundTrip(empty).ok, true);
});

test('CSV: header, oldest first, decimal amounts, kind', () => {
  const categories = [{ id: 'c1', name: 'Food', kind: 'expense' }, { id: 'c2', name: 'Pay', kind: 'income' }];
  const csv = transactionsCsv([
    { id: 't2', date: '2026-03-02', amountCents: 400000, categoryId: 'c2', note: null },
    { id: 't1', date: '2026-03-01', amountCents: 1250, categoryId: 'c1', note: 'Made-up lunch, with "friends"' },
  ], categories);
  assert.ok(csv.startsWith('﻿'), 'UTF-8 byte-order mark for Excel');
  assert.deepEqual(csv.slice(1).split('\r\n'), [
    'Date,Category,Kind,Amount,Note',
    '2026-03-01,Food,expense,12.50,"Made-up lunch, with ""friends"""',
    '2026-03-02,Pay,income,4000.00,',
    '',
  ]);
});

test('CSV: text that looks like a formula is made safe', () => {
  assert.equal(csvField('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(csvField('+1'), "'+1");
  assert.equal(csvField('@x'), "'@x");
  assert.equal(csvField('-2'), "'-2");
  assert.equal(csvField('line\nbreak'), '"line\nbreak"');
  assert.equal(csvField(null), '');
  assert.equal(csvField('12.50'), '12.50');
});

test('reminder: after 14 days, or never backed up once there is data', () => {
  assert.equal(reminderText('2026-03-01', '2026-03-15', true), null, '14 days: not yet');
  assert.equal(reminderText('2026-03-01', '2026-03-17', true), 'Last backup 16 days ago. Back up now');
  assert.equal(reminderText(null, '2026-03-17', true), 'No backup yet. Back up now');
  assert.equal(reminderText(null, '2026-03-17', false), null, 'nothing to back up yet');
});

test('dates: daysBetween across daylight saving; long format', () => {
  assert.equal(daysBetween('2026-03-01', '2026-03-17'), 16);
  assert.equal(daysBetween('2026-11-01', '2026-11-02'), 1);
  assert.equal(daysBetween('2026-03-17', '2026-03-01'), -16);
  assert.equal(formatDateLong('2026-12-03'), 'Dec 3, 2026');
});

test('.gitignore keeps backup and CSV exports out of the repository', async () => {
  const { execFileSync } = await import('node:child_process');
  for (const name of [backupFileName('2026-03-04'), csvFileName('2026-03-04'), `exports/${backupFileName('2026-03-04')}`]) {
    // git check-ignore exits 0 (and prints the name) when the path is ignored
    assert.equal(execFileSync('git', ['check-ignore', '--no-index', name], { encoding: 'utf8' }).trim(), name);
  }
});
