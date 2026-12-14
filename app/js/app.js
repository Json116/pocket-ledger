// App entry point: opens on-device storage, then starts the screens.
import { openDB } from './db.js';
import { loadSettings } from './settings-store.js';
import { requestPersistence } from './persist.js';
import { initSettings } from './screens/settings.js';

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
  const persistent = await requestPersistence();
  initSettings({ persistent });
}

start();
