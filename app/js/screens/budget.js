// Budget tab: month switcher; transactions and budgets arrive in build steps 4-5.
import { screenHeader, monthSwitcher, emptyState } from '../ui/components.js';
import { toISODate, monthKey, addMonths, formatMonthShort } from '../dates.js';
import { comingSoonSheet } from './coming-soon.js';

let month = monthKey(toISODate());

function draw(view) {
  view.replaceChildren(
    screenHeader({
      title: 'Budget',
      actions: [monthSwitcher({
        label: formatMonthShort(month),
        onPrevious: () => { month = addMonths(month, -1); draw(view); },
        onNext: () => { month = addMonths(month, 1); draw(view); },
      })],
    }),
    emptyState({ title: 'No transactions this month yet', text: 'Tap + to add one.' }),
  );
}

export default {
  addLabel: 'Add transaction',
  onAdd: () => comingSoonSheet('Add transaction', 4),
  render(view) {
    draw(view);
  },
};
