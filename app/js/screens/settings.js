// Settings: opened from the gear on Overview. Light/Dark theme switch, storage
// status and (local preview only) developer tools.
import { h, appendChildren } from '../ui/dom.js';
import {
  screenHeader, headerButton, sectionHeader, listGroup, settingRow, segmented, rowButton, footnote,
} from '../ui/components.js';
import { confirmAction } from '../ui/sheet.js';
import { getTheme, setTheme } from '../theme.js';
import { countAll } from '../db.js';
import { isLocalDev } from '../dev.js';
import { loadDemoData, clearAllData } from '../dev-tools.js';
import { appState } from '../app-state.js';
import { loadSettings } from '../settings-store.js';
import { getImportUndo } from '../backup-store.js';
import { exportBackup, exportCsv, importBackupFile, confirmUndoImport } from '../backup-actions.js';
import { formatDateLong } from '../dates.js';

// A message to show after the screen redraws (e.g. "Backup imported").
let pendingStatus = null;

const PERSISTENCE_TEXT = { true: 'Protected', false: 'Not protected', null: 'Unknown' };

function countsText(counts) {
  return `${counts.transactions} transactions · ${counts.categories} categories · ${counts.accounts} accounts`;
}

function backupSection({ settings, undo, refresh }) {
  const status = footnote(pendingStatus ?? '', { id: 'backup-status', 'aria-live': 'polite', hidden: !pendingStatus });
  pendingStatus = null;
  const show = (message) => {
    if (!message) return;
    status.textContent = message;
    status.hidden = false;
  };
  const run = (action, { redraw = false } = {}) => async () => {
    try {
      const message = await action();
      if (redraw && message) {
        pendingStatus = message;
        refresh();
      } else show(message);
    } catch (error) {
      console.error(error);
      show(`Something went wrong: ${error.message}`);
    }
  };
  const fileInput = h('input', {
    type: 'file', accept: '.json,application/json', hidden: true, id: 'import-file',
    onChange: (event) => {
      const [file] = event.target.files;
      event.target.value = ''; // so the same file can be picked again
      if (file) run(() => importBackupFile(file), { redraw: true })();
    },
  });
  const last = settings.lastExportDate ? `Last backup: ${formatDateLong(settings.lastExportDate)}.` : 'No backup yet.';
  return [
    sectionHeader('Backup'),
    listGroup(
      rowButton('Export backup', { onClick: run(exportBackup, { redraw: true }) }),
      rowButton('Export transactions (CSV)', { onClick: run(exportCsv) }),
      rowButton('Import backup', { onClick: () => fileInput.click() }),
      undo ? rowButton('Undo last import', { onClick: run(confirmUndoImport, { redraw: true }) }) : null,
    ),
    fileInput,
    footnote(`${last} Backups include everything except your price API key. Save them to Files or iCloud Drive.`),
    status,
  ];
}

export default {
  async render(view, { navigate, refresh }) {
    const [settings, undo] = await Promise.all([loadSettings(), getImportUndo()]);
    const counts = h('span', { class: 'row-value row-value-small', id: 'storage-counts' }, countsText(await countAll()));
    const devStatus = footnote('Local preview only. Demo data is fictional.', { id: 'dev-status' });

    async function devAction(action, message, confirmLabel, doneText) {
      if (!(await confirmAction({ message, confirmLabel }))) return;
      try {
        await action();
        devStatus.textContent = doneText;
      } catch (error) {
        devStatus.textContent = `Failed: ${error.message}`;
      }
      counts.textContent = countsText(await countAll());
    }

    appendChildren(view, [
      screenHeader({
        title: 'Settings',
        leading: headerButton({ iconName: 'chevron-left', label: 'Back', onClick: () => navigate('overview') }),
      }),

      sectionHeader('Appearance'),
      listGroup(settingRow('Theme', segmented({
        label: 'Theme',
        options: [{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }],
        selected: getTheme(),
        onChange: setTheme,
      }))),

      sectionHeader('Data'),
      listGroup(
        settingRow('Storage', h('span', { class: 'row-value', id: 'storage-persistent' }, PERSISTENCE_TEXT[String(appState.persistent)])),
        h('div', { class: 'list-row' }, counts),
      ),
      footnote('Your data is stored only on this device. Export a backup regularly.'),
      backupSection({ settings, undo, refresh }),
    ]);

    if (isLocalDev()) {
      appendChildren(view, [
        sectionHeader('Developer'),
        listGroup(
          rowButton('Load demo data', {
            onClick: () => devAction(loadDemoData, 'Replace all data in this browser with fictional demo data?', 'Load demo data', 'Demo data loaded.'),
          }),
          rowButton('Delete all data', {
            tone: 'negative',
            onClick: () => devAction(clearAllData, 'Delete all data in this browser? Settings are kept and the starter categories come back.', 'Delete all data', 'All data deleted. Starter categories restored.'),
          }),
          rowButton('Component gallery', { onClick: () => navigate('gallery') }),
        ),
        devStatus,
      ]);
    }
  },
};
