// Settings: opened from the gear on Overview. Light/Dark theme switch, live price
// API key, storage status, backups and (local preview only) developer tools.
import { h, appendChildren } from '../ui/dom.js';
import {
  screenHeader, headerButton, sectionHeader, listGroup, settingRow, segmented, rowButton, footnote,
} from '../ui/components.js';
import { confirmAction, openSheet } from '../ui/sheet.js';
import { fieldRow, textInput, formError } from '../ui/components.js';
import { updateSettings } from '../settings-store.js';
import { validateApiKey, refreshPrices } from '../prices.js';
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

/** "••••3f9a": enough to recognise the key, never the whole of it on screen. */
function maskedKey(key) {
  return `••••${key.slice(-4)}`;
}

function pricesSection({ settings, refresh }) {
  const key = settings.finnhubApiKey ?? '';
  const open = () => {
    const input = textInput({
      name: 'apiKey', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done',
      placeholder: key ? maskedKey(key) : 'Paste your key',
    });
    const error = formError();
    openSheet({
      title: 'Finnhub API key',
      focus: input,
      body: [
        h('div', { class: 'list-group' }, fieldRow('API key', input)),
        footnote('Get a free key at finnhub.io (sign up, then copy the key from your dashboard). It is stored only on this phone and is never included in backups. Only ticker symbols and the key are sent to Finnhub.'),
        error,
      ],
      onSave: async () => {
        const problem = validateApiKey(input.value);
        if (problem) {
          error.textContent = problem;
          error.hidden = false;
          input.focus();
          return false;
        }
        await updateSettings({ finnhubApiKey: input.value.trim() });
        refreshPrices({ force: true });
        refresh();
        return true;
      },
      deleteLabel: 'Remove key',
      deleteMessage: 'Remove the API key? Prices stay at their last update until you add a key again.',
      onDelete: key ? async () => {
        await updateSettings({ finnhubApiKey: '' });
        refresh();
      } : null,
    });
  };
  return [
    sectionHeader('Live prices'),
    listGroup(settingRow('Finnhub API key', h('button', { class: 'row-link', type: 'button', onClick: open }, key ? maskedKey(key) : 'Add'))),
    footnote(key
      ? 'Prices update when the app opens (at most every 15 minutes) and when you refresh Investments.'
      : 'Add a free Finnhub key for live stock and ETF prices. Without one, holdings use the price you enter or their last trade.'),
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

      pricesSection({ settings, refresh }),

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
