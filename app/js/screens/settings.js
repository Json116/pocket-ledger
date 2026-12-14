// Settings screen: opened from the gear on Overview. Holds the Light/Dark theme
// switch, storage status and (local preview only) developer tools.
// Navigation here is minimal; the app shell (build step 3) replaces it.
import { getTheme, setTheme } from '../theme.js';
import { countAll } from '../db.js';
import { isLocalDev } from '../dev.js';
import { loadDemoData, clearAllData } from '../dev-tools.js';

const $ = (selector) => document.querySelector(selector);

function show(screen) {
  $('#screen-overview').hidden = screen !== 'overview';
  $('#screen-settings').hidden = screen !== 'settings';
  window.scrollTo(0, 0);
}

function renderTheme() {
  const current = getTheme();
  for (const button of document.querySelectorAll('[data-theme-option]')) {
    button.setAttribute('aria-pressed', String(button.dataset.themeOption === current));
  }
}

async function renderCounts() {
  const counts = await countAll();
  $('#storage-counts').textContent =
    `${counts.transactions} transactions · ${counts.categories} categories · ${counts.accounts} accounts`;
}

function renderPersistence(persistent) {
  const text = { true: 'Protected', false: 'Not protected', null: 'Unknown' }[String(persistent)];
  $('#storage-persistent').textContent = text;
}

async function runDevAction(action, confirmText, doneText) {
  if (!window.confirm(confirmText)) return;
  const status = $('#dev-status');
  try {
    await action();
    status.textContent = doneText;
  } catch (error) {
    status.textContent = `Failed: ${error.message}`;
  }
  await renderCounts();
}

/** Wires up the Settings screen. `persistent` is the result of requestPersistence(). */
export function initSettings({ persistent }) {
  $('#open-settings').addEventListener('click', () => {
    renderTheme();
    renderCounts();
    show('settings');
  });
  $('#close-settings').addEventListener('click', () => show('overview'));

  for (const button of document.querySelectorAll('[data-theme-option]')) {
    button.addEventListener('click', () => {
      setTheme(button.dataset.themeOption);
      renderTheme();
    });
  }

  renderTheme();
  renderPersistence(persistent);

  if (isLocalDev()) {
    $('#dev-tools').hidden = false;
    $('#load-demo').addEventListener('click', () => runDevAction(
      loadDemoData,
      'Replace all data in this browser with fictional demo data?',
      'Demo data loaded.',
    ));
    $('#clear-data').addEventListener('click', () => runDevAction(
      clearAllData,
      'Delete all data in this browser? Settings are kept.',
      'All data deleted.',
    ));
  }
}
