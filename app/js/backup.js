// Backup file format: building, checking and summarising backups, and the CSV export
// of transactions. Pure functions (no storage, no network): see backup-store.js.
//
// A backup is one JSON file:
//   { format: 'pocket-ledger-backup', formatVersion: 1, schemaVersion, exportedAt,
//     settings: { currency }, data: { categories: [...], transactions: [...], ... } }
// It never contains the Finnhub API key. The price cache is left out (it is fetched again).
import { STORES } from './schema.js';
import { isISODate, toISODate, daysBetween } from './dates.js';
import { isCents, centsToDecimalString } from './money.js';
import { CATEGORY_KINDS, CATEGORY_ICONS, NAME_MAX_LENGTH } from './categories.js';
import { CATEGORY_COLORS } from './ui/components.js';
import { NOTE_MAX_LENGTH } from './transactions.js';
import { ACCOUNT_TYPES, ACCOUNT_NAME_MAX, APY_MAX } from './accounts.js';
import { validateMortgage, validateExtraPayment } from './mortgage.js';
import { validateHolding, validateTradeFields, position } from './investments.js';
import { FREQUENCIES, RECURRING_NAME_MAX } from './recurring.js';

export const BACKUP_FORMAT = 'pocket-ledger-backup';
export const BACKUP_FORMAT_VERSION = 1;
export const MAX_BACKUP_BYTES = 50 * 1024 * 1024;
const MAX_ERRORS = 10;

/** The stores saved in a backup, in the order they are restored. */
export const BACKUP_STORES = [
  STORES.categories, STORES.transactions, STORES.recurring, STORES.accounts, STORES.balances,
  STORES.mortgages, STORES.holdings, STORES.trades, STORES.snapshots,
];

// Stores keyed by something other than id.
const KEYS = { [STORES.snapshots]: 'date' };

export function backupFileName(isoDate = toISODate()) {
  return `pocket-ledger-backup-${isoDate}.json`;
}

export function csvFileName(isoDate = toISODate()) {
  return `pocket-ledger-transactions-${isoDate}.csv`;
}

/**
 * Builds a backup object. data: { storeName: records[] } (missing stores count as empty);
 * settings: the Settings record (only the currency is kept).
 */
export function buildBackup(data, settings, { schemaVersion, now = new Date() }) {
  return {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    schemaVersion,
    exportedAt: now.toISOString(),
    settings: { currency: settings?.currency ?? 'USD' },
    data: Object.fromEntries(BACKUP_STORES.map((name) => [name, data[name] ?? []])),
  };
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isId = (v) => typeof v === 'string' && v.length > 0 && v.length <= 100;
const optionalString = (v, max) => v == null || (typeof v === 'string' && v.length <= max);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Readable names for error messages: "Transaction 12: ..."
const RECORD_NAMES = {
  categories: 'Category', transactions: 'Transaction', recurring: 'Recurring item', accounts: 'Account',
  balances: 'Balance entry', mortgages: 'Mortgage', holdings: 'Holding', trades: 'Trade', snapshots: 'Snapshot',
};

/**
 * Checks a whole backup before anything is changed. Returns { ok: true, backup } or
 * { ok: false, errors: [messages] }. Checks the format, every record's key fields,
 * and that links between records (transaction -> category, ...) point somewhere.
 */
export function validateBackup(backup) {
  const errors = [];
  const fail = (message) => {
    errors.push(message);
    return { ok: false, errors };
  };
  if (!isObject(backup) || backup.format !== BACKUP_FORMAT) return fail('This isn’t a Pocket Ledger backup file.');
  if (!Number.isInteger(backup.formatVersion) || backup.formatVersion < 1) return fail('The backup’s format version is missing.');
  if (backup.formatVersion > BACKUP_FORMAT_VERSION) {
    return fail('This backup was made by a newer version of the app. Update the app (reload it) and try again.');
  }
  if (typeof backup.exportedAt !== 'string' || Number.isNaN(Date.parse(backup.exportedAt))) return fail('The backup’s date is missing.');
  if (!isObject(backup.settings) || !/^[A-Z]{3}$/.test(backup.settings.currency ?? '')) return fail('The backup’s settings are missing or damaged.');
  if (!isObject(backup.data)) return fail('The backup has no data section.');

  const add = (message) => { if (errors.length < MAX_ERRORS + 1) errors.push(message); };
  const ids = {};
  for (const name of BACKUP_STORES) {
    const records = backup.data[name];
    ids[name] = new Set();
    if (records === undefined) continue; // an empty store may be left out
    if (!Array.isArray(records)) { add(`The ${name} list is damaged.`); continue; }
    const key = KEYS[name] ?? 'id';
    records.forEach((r, i) => {
      const label = `${RECORD_NAMES[name]} ${i + 1}`;
      if (!isObject(r)) return add(`${label} is damaged.`);
      const value = r[key];
      if (key === 'date' ? !isISODate(value) : !isId(value)) return add(`${label} has no valid ${key}.`);
      if (ids[name].has(value)) return add(`${label} appears twice.`);
      ids[name].add(value);
    });
  }
  if (errors.length) return finish();

  const { categories = [], transactions = [], recurring = [], accounts = [], balances = [], mortgages = [], holdings = [], trades = [] } = backup.data;
  const cardIds = new Set(accounts.filter((a) => a?.type === 'credit card').map((a) => a.id));
  const names = new Set();
  categories.forEach((c, i) => {
    const label = `Category ${i + 1}`;
    if (typeof c.name !== 'string' || !c.name.trim() || c.name.length > NAME_MAX_LENGTH) return add(`${label} has no valid name.`);
    const lower = c.name.trim().toLowerCase();
    if (names.has(lower)) add(`${label}: the name “${c.name}” is used twice.`);
    names.add(lower);
    if (!CATEGORY_KINDS.includes(c.kind)) add(`${label} (${c.name}) has an unknown type.`);
    if (!(c.budgetCents == null || (isCents(c.budgetCents) && c.budgetCents > 0))) add(`${label} (${c.name}) has an invalid budget.`);
    if (!CATEGORY_COLORS.includes(c.color)) add(`${label} (${c.name}) has an unknown colour.`);
    if (!CATEGORY_ICONS.includes(c.icon)) add(`${label} (${c.name}) has an unknown icon.`);
    if (!Number.isFinite(c.sortOrder)) add(`${label} (${c.name}) has no sort order.`);
    if (typeof c.archived !== 'boolean') add(`${label} (${c.name}) has no archived flag.`);
  });
  transactions.forEach((t, i) => {
    const label = `Transaction ${i + 1}`;
    if (!isISODate(t.date)) add(`${label} has an invalid date.`);
    if (!(isCents(t.amountCents) && t.amountCents > 0)) add(`${label} has an invalid amount.`);
    if (!ids.categories.has(t.categoryId)) add(`${label} belongs to a category that isn’t in the backup.`);
    if (!optionalString(t.note, NOTE_MAX_LENGTH)) add(`${label} has an invalid note.`);
    if (t.recurringId != null && !ids.recurring.has(t.recurringId)) add(`${label} belongs to a recurring item that isn’t in the backup.`);
    if (t.cardAccountId != null && !cardIds.has(t.cardAccountId)) add(`${label} was paid with a card that isn’t in the backup.`);
  });
  recurring.forEach((r, i) => {
    const label = `Recurring item ${i + 1}`;
    if (typeof r.name !== 'string' || !r.name.trim() || r.name.length > RECURRING_NAME_MAX) return add(`${label} has no valid name.`);
    if (!ids.categories.has(r.categoryId)) add(`${label} (${r.name}) belongs to a category that isn’t in the backup.`);
    if (!(isCents(r.amountCents) && r.amountCents > 0)) add(`${label} (${r.name}) has an invalid amount.`);
    if (!FREQUENCIES.includes(r.frequency)) add(`${label} (${r.name}) has an unknown frequency.`);
    if (!isISODate(r.nextDueDate) || !isISODate(r.startDate ?? r.nextDueDate)) add(`${label} (${r.name}) has an invalid date.`);
    if (typeof r.active !== 'boolean') add(`${label} (${r.name}) has no active flag.`);
    if (r.cardAccountId != null && !cardIds.has(r.cardAccountId)) add(`${label} (${r.name}) is paid with a card that isn’t in the backup.`);
  });
  const accountNames = new Set();
  accounts.forEach((a, i) => {
    const label = `Account ${i + 1}`;
    if (typeof a.name !== 'string' || !a.name.trim() || a.name.length > ACCOUNT_NAME_MAX) return add(`${label} has no valid name.`);
    const lower = a.name.trim().toLowerCase();
    if (accountNames.has(lower)) add(`${label}: the name “${a.name}” is used twice.`);
    accountNames.add(lower);
    if (!ACCOUNT_TYPES[a.type]) add(`${label} (${a.name}) has an unknown type.`);
    if (a.apyPercent != null && !(Number.isFinite(a.apyPercent) && a.apyPercent > 0 && a.apyPercent <= APY_MAX)) add(`${label} (${a.name}) has an invalid APY.`);
    if (!Number.isFinite(a.sortOrder)) add(`${label} (${a.name}) has no sort order.`);
    if (typeof a.archived !== 'boolean') add(`${label} (${a.name}) has no archived flag.`);
  });
  balances.forEach((b, i) => {
    const label = `Balance entry ${i + 1}`;
    if (!ids.accounts.has(b.accountId)) add(`${label} belongs to an account that isn’t in the backup.`);
    if (!isISODate(b.date)) add(`${label} has an invalid date.`);
    if (!isCents(b.balanceCents)) add(`${label} has an invalid balance.`);
  });
  mortgages.forEach((m, i) => {
    const label = `Mortgage ${i + 1}`;
    if (!ids.accounts.has(m.accountId)) add(`${label} belongs to an account that isn’t in the backup.`);
    if (validateMortgage({ ...m, escrowCents: m.escrowCents ?? null })) add(`${label} has invalid loan details.`);
    if (m.propertyAccountId != null && !ids.accounts.has(m.propertyAccountId)) add(`${label} links to a home that isn’t in the backup.`);
    if (!Array.isArray(m.extraPayments) || m.extraPayments.some((x) => validateExtraPayment(x ?? {}))) add(`${label} has an invalid extra payment.`);
  });
  const holdingNames = new Set();
  holdings.forEach((x, i) => {
    const label = `Holding ${i + 1}`;
    const problem = validateHolding(x ?? {}, []);
    if (problem) return add(`${label} ${x?.ticker ? `(${x.ticker}) ` : ''}is invalid: ${problem.message}`);
    const lower = x.ticker.trim().toLowerCase();
    if (holdingNames.has(lower)) add(`${label}: “${x.ticker}” is listed twice.`);
    holdingNames.add(lower);
    if (x.accountId != null && !ids.accounts.has(x.accountId)) add(`${label} (${x.ticker}) belongs to an account that isn’t in the backup.`);
  });
  const tradesByHolding = new Map();
  trades.forEach((t, i) => {
    if (!ids.holdings.has(t.holdingId)) add(`Trade ${i + 1} belongs to a holding that isn’t in the backup.`);
    if (validateTradeFields(t ?? {}, '9999-12-31')) add(`Trade ${i + 1} is invalid: ${validateTradeFields(t, '9999-12-31').message}`);
    if (!tradesByHolding.has(t.holdingId)) tradesByHolding.set(t.holdingId, []);
    tradesByHolding.get(t.holdingId).push(t);
  });
  for (const [holdingId, list] of tradesByHolding) {
    if (position(list).problem) add(`The trades of holding ${holdings.find((x) => x.id === holdingId)?.ticker ?? holdingId} sell more shares than were bought.`);
  }
  const SNAPSHOT_FIELDS = ['netWorthCents', 'assetsCents', 'liabilitiesCents', 'portfolioCents', 'investedCents'];
  (backup.data.snapshots ?? []).forEach((snap, i) => {
    if (SNAPSHOT_FIELDS.some((f) => snap[f] != null && !Number.isSafeInteger(snap[f]))) add(`Snapshot ${i + 1} (${snap.date}) has an amount that isn’t whole cents.`);
  });
  return finish();

  function finish() {
    if (!errors.length) return { ok: true, backup };
    if (errors.length > MAX_ERRORS) return { ok: false, errors: [...errors.slice(0, MAX_ERRORS), 'And more problems…'] };
    return { ok: false, errors };
  }
}

/** Parses the text of a backup file and checks it. Same result shape as validateBackup. */
export function parseBackup(text) {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, errors: ['The file is empty.'] };
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, errors: ['The file is too large to be a backup.'] };
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['The file isn’t valid JSON, so it can’t be a backup. It may be damaged or incomplete.'] };
  }
  return validateBackup(json);
}

/** Record counts per store. */
export function backupCounts(backup) {
  return Object.fromEntries(BACKUP_STORES.map((name) => [name, backup.data[name]?.length ?? 0]));
}

/** "Backup from Dec 3, 2026: 412 transactions, 9 accounts, 6 holdings" (local date of export). */
export function backupSummary(backup) {
  const counts = backupCounts(backup);
  const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(backup.exportedAt));
  return `Backup from ${date}: ${plural(counts.transactions, 'transaction')}, ${plural(counts.accounts, 'account')}, ${plural(counts.holdings, 'holding')}`;
}

// ---------- CSV export ----------

/**
 * One CSV field. Quoted when needed; text starting with = + - @ (or a tab/return) gets
 * a leading ' so spreadsheet apps show it as text instead of running it as a formula.
 */
export function csvField(value) {
  let text = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * Transactions as CSV (date, category, kind, amount, note), oldest first. Amounts are
 * positive decimals (12.50); the kind says whether it is an expense, income or saving.
 * Starts with a byte-order mark so Excel reads the text as UTF-8.
 */
export function transactionsCsv(transactions, categories) {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const sorted = [...transactions].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.createdAt ?? '').localeCompare(b.createdAt ?? '')));
  const rows = [['Date', 'Category', 'Kind', 'Amount', 'Note']];
  for (const t of sorted) {
    const category = byId.get(t.categoryId);
    rows.push([t.date, category?.name ?? 'Unknown', category?.kind ?? 'expense', centsToDecimalString(t.amountCents), t.note ?? '']);
  }
  return `﻿${rows.map((row) => row.map(csvField).join(',')).join('\r\n')}\r\n`;
}

// ---------- Backup reminder ----------

export const REMINDER_DAYS = 14;

/**
 * The Overview reminder text, or null when none is due.
 *   lastExportDate  "YYYY-MM-DD" or null (never exported)
 *   hasData         whether there is anything worth backing up
 */
export function reminderText(lastExportDate, today, hasData) {
  if (!lastExportDate) return hasData ? 'No backup yet. Back up now' : null;
  const days = daysBetween(lastExportDate, today);
  return days > REMINDER_DAYS ? `Last backup ${days} days ago. Back up now` : null;
}
