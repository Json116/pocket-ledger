// Overview (home tab). Net worth and accounts are filled in by later build steps.
import { screenHeader, headerButton, heroCard, sectionHeader, emptyState } from '../ui/components.js';
import { formatMoney } from '../money.js';

let range = '1M';

export default {
  render(view, { navigate }) {
    view.append(
      screenHeader({
        title: 'Overview',
        actions: [headerButton({ iconName: 'settings', label: 'Settings', onClick: () => navigate('settings') })],
      }),
      heroCard({
        label: 'Net worth',
        value: formatMoney(0),
        chip: 'No history yet',
        ranges: { selected: range, onSelect: (r) => { range = r; } },
      }),
      sectionHeader('Accounts', { text: 'See all', onClick: () => navigate('accounts') }),
      emptyState({ title: 'No accounts yet', text: 'Add savings, your mortgage and other accounts in the Accounts tab.' }),
    );
  },
};
