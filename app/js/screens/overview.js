// Overview (home tab). Net worth and accounts are filled in by later build steps.
import { screenHeader, headerButton, heroCard, sectionHeader, emptyState } from '../ui/components.js';
import { formatMoney } from '../money.js';
import { h, icon, appendChildren } from '../ui/dom.js';
import { loadSettings } from '../settings-store.js';
import { count } from '../db.js';
import { STORES } from '../schema.js';
import { toISODate } from '../dates.js';
import { reminderText } from '../backup.js';
import { exportBackup } from '../backup-actions.js';

let range = '1M';

export default {
  async render(view, { navigate, refresh }) {
    appendChildren(view, [
      screenHeader({
        title: 'Overview',
        actions: [headerButton({ iconName: 'settings', label: 'Settings', onClick: () => navigate('settings') })],
      }),
      await backupBanner(refresh),
      heroCard({
        label: 'Net worth',
        value: formatMoney(0),
        chip: 'No history yet',
        ranges: { selected: range, onSelect: (r) => { range = r; } },
      }),
      sectionHeader('Accounts', { text: 'See all', onClick: () => navigate('accounts') }),
      emptyState({ title: 'No accounts yet', text: 'Add savings, your mortgage and other accounts in the Accounts tab.' }),
    ]);
  },
};

/** "Last backup 16 days ago. Back up now": tapping it starts an export. */
async function backupBanner(refresh) {
  const settings = await loadSettings();
  const counts = await Promise.all([STORES.transactions, STORES.accounts, STORES.holdings].map((s) => count(s)));
  const text = reminderText(settings.lastExportDate, toISODate(), counts.some((n) => n > 0));
  if (!text) return null;
  return h('button', {
    class: 'banner', type: 'button',
    onClick: async () => {
      try {
        await exportBackup();
        refresh();
      } catch (error) {
        console.error(error);
      }
    },
  }, h('span', { class: 'banner-text' }, text), icon('chevron-right'));
}
