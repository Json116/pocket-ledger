// Accounts tab: assets and liabilities arrive in build step 10.
import { screenHeader, emptyState } from '../ui/components.js';
import { comingSoonSheet } from './coming-soon.js';

export default {
  addLabel: 'Add account',
  onAdd: () => comingSoonSheet('Add account', 10),
  render(view) {
    view.append(
      screenHeader({ title: 'Accounts' }),
      emptyState({ title: 'No accounts yet', text: 'Tap + to add savings, a mortgage, loans or other assets.' }),
    );
  },
};
