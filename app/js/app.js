// App entry point: opens on-device storage, then starts the app shell.
import { openDB } from './db.js';
import { loadSettings } from './settings-store.js';
import { requestPersistence } from './persist.js';
import { appState } from './app-state.js';
import { startShell, refreshScreen } from './shell.js';
import { runCatchUp } from './recurring.js';
import { startUpdates } from './updates.js';

function showError(message) {
  const banner = document.querySelector('#app-error');
  banner.textContent = message;
  banner.hidden = false;
}

async function start() {
  try {
    await openDB();
    await loadSettings();
  } catch (error) {
    console.error(error);
    showError('On-device storage could not be opened, so nothing can be saved. ' +
      'Private Browsing blocks storage; open the app normally and try again.');
    return;
  }
  appState.persistent = await requestPersistence();
  await catchUpRecurring();
  startShell();
  startUpdates();
  // A home-screen app is often resumed rather than reopened: catch up then too.
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'visible' && (await catchUpRecurring()) > 0 && !document.querySelector('.sheet-layer')) {
      refreshScreen();
    }
  });
}

/** Adds any recurring transactions that have come due. Never stops the app from starting. */
async function catchUpRecurring() {
  try {
    return await runCatchUp();
  } catch (error) {
    console.error('Recurring items could not be brought up to date:', error);
    return 0;
  }
}

start();
