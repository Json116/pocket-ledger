// Backups and the device's storage: export all data, import a checked backup
// (replacing everything, after keeping a copy for "Undo last import"), and undo.
import { getAll, get, writeMany } from './db.js';
import { STORES, SCHEMA_VERSION } from './schema.js';
import { cardPaymentCategory } from './starter-categories.js';
import { loadSettings, updateSettings } from './settings-store.js';
import { BACKUP_STORES, buildBackup, validateBackup } from './backup.js';
import { toISODate } from './dates.js';

const UNDO_ID = 'last-import';

/** Every record of every backed-up store. */
export async function readAllData() {
  const entries = await Promise.all(BACKUP_STORES.map(async (name) => [name, await getAll(name)]));
  return Object.fromEntries(entries);
}

/** A backup of everything on this device (never includes the API key). */
export async function createBackup(now = new Date()) {
  const [data, settings] = await Promise.all([readAllData(), loadSettings()]);
  return buildBackup(data, settings, { schemaVersion: SCHEMA_VERSION, now });
}

export function markExported(isoDate = toISODate()) {
  return updateSettings({ lastExportDate: isoDate });
}

/** Operations that replace all backed-up data with a backup's records, exactly as saved. */
export function replaceOps(backup, settings) {
  return [
    ...BACKUP_STORES.map((store) => ({ store, clear: true })),
    ...BACKUP_STORES.flatMap((store) => (backup.data[store] ?? []).map((put) => ({ store, put, restore: true }))),
    // Keep this device's own settings (API key, last export date); take the backup's currency.
    { store: STORES.settings, put: { ...settings, currency: backup.settings.currency } },
    // A backup from before card payments (schema v4) has no Card payment category.
    ...((backup.data.categories ?? []).some((c) => c.kind === 'transfer')
      ? [] : [{ store: STORES.categories, put: cardPaymentCategory() }]),
  ];
}

/**
 * Replaces all data with a checked backup. In the same database transaction, keeps a
 * copy of the current data so the import can be undone. Nothing changes on failure.
 */
export async function importBackup(backup) {
  const checked = validateBackup(backup);
  if (!checked.ok) throw new Error(checked.errors[0]);
  const settings = await loadSettings();
  const current = await createBackup();
  await writeMany([
    ...replaceOps(backup, settings),
    { store: STORES.importUndo, clear: true },
    { store: STORES.importUndo, put: { id: UNDO_ID, importedAt: new Date().toISOString(), backup: current } },
  ]);
}

/** The copy kept by the last import, or undefined. */
export function getImportUndo() {
  return get(STORES.importUndo, UNDO_ID);
}

/** Puts back the data from before the last import, then forgets the copy. */
export async function undoImport() {
  const undo = await getImportUndo();
  if (!undo) throw new Error('There is no import to undo.');
  const checked = validateBackup(undo.backup);
  if (!checked.ok) throw new Error('The saved copy is damaged, so the import can’t be undone.');
  const settings = await loadSettings();
  await writeMany([
    ...replaceOps(undo.backup, settings),
    { store: STORES.importUndo, delete: UNDO_ID },
  ]);
}
