// Investments tab: holdings, trades and live prices arrive in build steps 12-14.
import { screenHeader, heroCard, emptyState } from '../ui/components.js';
import { formatMoney } from '../money.js';
import { comingSoonSheet } from './coming-soon.js';

let range = '1M';

export default {
  addLabel: 'Add holding',
  onAdd: () => comingSoonSheet('Add holding', 12),
  render(view) {
    view.append(
      screenHeader({ title: 'Investments' }),
      heroCard({
        label: 'Portfolio value',
        value: formatMoney(0),
        ranges: { selected: range, onSelect: (r) => { range = r; } },
      }),
      emptyState({ title: 'No holdings yet', text: 'Tap + to add a stock, fund or other investment.' }),
    );
  },
};
