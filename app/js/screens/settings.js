// Settings: opened from the gear on Overview. Light/Dark theme switch, storage
// status and (local preview only) developer tools.
import { h } from '../ui/dom.js';
import {
  screenHeader, headerButton, sectionHeader, listGroup, settingRow, segmented, rowButton, footnote,
} from '../ui/components.js';
import { confirmAction } from '../ui/sheet.js';
import { getTheme, setTheme } from '../theme.js';
import { countAll } from '../db.js';
import { isLocalDev } from '../dev.js';
import { loadDemoData, clearAllData } from '../dev-tools.js';
import { appState } from '../app-state.js';

const PERSISTENCE_TEXT = { true: 'Protected', false: 'Not protected', null: 'Unknown' };

function countsText(counts) {
  return `${counts.transactions} transactions · ${counts.categories} categories · ${counts.accounts} accounts`;
}

export default {
  async render(view, { navigate }) {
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

    view.append(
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
    );

    if (isLocalDev()) {
      view.append(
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
      );
    }
  },
};
