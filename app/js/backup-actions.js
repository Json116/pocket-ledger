// Backup flows with their sheets and confirmations, used by Settings and the
// Overview reminder: export (JSON), export transactions (CSV), import, undo import.
import { h } from './ui/dom.js';
import { listGroup, footnote, emptyState } from './ui/components.js';
import { openSheet, confirmAction } from './ui/sheet.js';
import { saveFile } from './ui/share.js';
import { getAll } from './db.js';
import { STORES } from './schema.js';
import { toISODate } from './dates.js';
import { backupFileName, csvFileName, transactionsCsv, parseBackup, backupSummary, backupCounts } from './backup.js';
import { createBackup, markExported, importBackup, undoImport } from './backup-store.js';

/**
 * Offers a file; if the browser needs a fresh tap (the data took a moment to gather),
 * shows a sheet with a button to save it. Resolves true once saved or downloaded.
 */
async function offerFile(file, title) {
  try {
    return (await saveFile(file)) !== 'cancelled';
  } catch (error) {
    if (error.name !== 'NotAllowedError') throw error;
  }
  return new Promise((resolve) => {
    let saved = false;
    openSheet({
      title,
      saveLabel: 'Save',
      body: [footnote(`${file.name} is ready. Tap Save to choose where to keep it.`)],
      onSave: async () => {
        saved = (await saveFile(file)) !== 'cancelled';
        return true;
      },
      onClose: () => resolve(saved),
    });
  });
}

/** Exports all data as a JSON backup. Returns a status message. */
export async function exportBackup() {
  const today = toISODate();
  const backup = await createBackup();
  const file = new File([JSON.stringify(backup)], backupFileName(today), { type: 'application/json' });
  if (!(await offerFile(file, 'Backup ready'))) return 'Backup not saved.';
  await markExported(today);
  return 'Backup saved. Keep it somewhere safe, such as iCloud Drive.';
}

/** Exports transactions as CSV. Returns a status message. */
export async function exportCsv() {
  const [transactions, categories] = await Promise.all([getAll(STORES.transactions), getAll(STORES.categories)]);
  const file = new File([transactionsCsv(transactions, categories)], csvFileName(), { type: 'text/csv' });
  return (await offerFile(file, 'CSV ready')) ? `Exported ${transactions.length} transactions.` : 'CSV not saved.';
}

/**
 * Checks a picked backup file and, after a summary and a confirmation, replaces all
 * data with it. Resolves a status message, or null if nothing happened.
 */
export async function importBackupFile(file) {
  const result = parseBackup(await file.text());
  if (!result.ok) {
    openSheet({
      title: 'Can’t import this file',
      cancelLabel: null,
      saveLabel: 'Done',
      onSave: () => true,
      body: [
        footnote('Nothing was changed. The problems found:'),
        listGroup(result.errors.map((e) => h('p', { class: 'list-row import-error' }, e))),
      ],
    });
    return 'Import cancelled: the file isn’t a valid backup. Nothing was changed.';
  }
  const { backup } = result;
  const counts = backupCounts(backup);
  return new Promise((resolve) => {
    let message = null;
    openSheet({
      title: 'Import backup',
      saveLabel: 'Replace',
      body: [
        h('p', { class: 'import-summary' }, backupSummary(backup)),
        listGroup(
          h('p', { class: 'list-row import-count' }, `${counts.categories} categories · ${counts.balances} balance entries · ${counts.trades} trades`),
        ),
        footnote('Importing replaces ALL data on this device with the backup. A copy of your current data is kept, so you can undo this from Settings.'),
        counts.transactions + counts.accounts + counts.holdings === 0
          ? emptyState({ title: 'This backup has no transactions, accounts or holdings', text: 'Check it’s the file you meant.' })
          : null,
      ],
      onSave: async () => {
        const ok = await confirmAction({ message: 'Replace all data on this device with this backup?', confirmLabel: 'Replace all data' });
        if (!ok) return false;
        await importBackup(backup);
        message = 'Backup imported. If something looks wrong, tap Undo last import.';
        return true;
      },
      onClose: () => resolve(message),
    });
  });
}

/** Undoes the last import after a confirmation. Returns a status message or null. */
export async function confirmUndoImport() {
  const ok = await confirmAction({
    message: 'Undo the last import? The data from before the import comes back, replacing what’s here now.',
    confirmLabel: 'Undo import',
  });
  if (!ok) return null;
  await undoImport();
  return 'Import undone. Your earlier data is back.';
}
