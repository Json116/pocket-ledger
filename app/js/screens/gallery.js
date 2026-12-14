// Component gallery: every shared component with made-up sample values, for
// checking the design in light and dark. Local preview only (see route.js).
import { h } from '../ui/dom.js';
import {
  screenHeader, headerButton, monthSwitcher, heroCard, card, sectionHeader, listGroup, listRow,
  iconTile, chip, chipRow, emptyState, segmented, button, footnote, fieldRow, amountInput,
  textInput, dateInput, selectInput, CATEGORY_COLORS,
} from '../ui/components.js';
import { openSheet, confirmAction } from '../ui/sheet.js';
import { formatMoney, parseMoney } from '../money.js';
import { toISODate } from '../dates.js';

const MINUS = '−';

function sampleSheet(result) {
  const amount = amountInput({ name: 'amount' });
  const category = selectInput([
    { value: 'groceries', label: 'Demo Groceries' },
    { value: 'dining', label: 'Demo Dining out' },
  ], { name: 'category' });
  const date = dateInput({ name: 'date', value: toISODate() });
  const note = textInput({ name: 'note', placeholder: 'Optional' });
  openSheet({
    title: 'Sample sheet',
    focus: amount,
    body: [
      listGroup(fieldRow('Amount', amount)),
      listGroup(fieldRow('Category', category), fieldRow('Date', date), fieldRow('Note', note)),
    ],
    onSave: () => {
      const cents = parseMoney(amount.value);
      if (cents == null || cents === 0) {
        amount.focus();
        return false; // keep the sheet open
      }
      result.textContent = `Saved ${formatMoney(cents)} on ${date.value}.`;
      return true;
    },
    onDelete: () => { result.textContent = 'Deleted (sample only).'; },
    deleteMessage: 'Delete this sample?',
  });
}

export default {
  render(view, { navigate }) {
    const result = footnote('Sheet results appear here.');
    view.append(
      screenHeader({
        title: 'Components',
        leading: headerButton({ iconName: 'chevron-left', label: 'Back', onClick: () => navigate('settings') }),
      }),
      footnote('Sample values only. Local preview only.'),

      sectionHeader('Header buttons'),
      h('div', { class: 'header-actions' },
        monthSwitcher({ label: 'Dec 2026', onPrevious: () => {}, onNext: () => {} }),
        headerButton({ iconName: 'settings', label: 'Settings' })),

      sectionHeader('Hero card'),
      heroCard({
        label: 'Net worth',
        value: formatMoney(12345678),
        chip: `▲ ${formatMoney(123456, { sign: 'always' })} · 1.0% this month`,
        ranges: { selected: '1M' },
      }),

      sectionHeader('Summary card'),
      card(
        h('p', { class: 'card-label' }, 'Spent in December'),
        h('p', { class: 'summary-value num' }, formatMoney(200000, { cents: false }), h('span', { class: 'summary-of' }, ` of ${formatMoney(250000, { cents: false })}`)),
        chipRow(
          chip('$500 left · 80% used', 'positive'),
          chip('Income $4,000'),
          chip('Saved $500')),
      ),

      sectionHeader('List rows', { text: 'See all', onClick: () => {} }),
      listGroup(
        listRow({ iconName: 'piggy-bank', color: 'green', title: 'Demo Savings', subtitle: 'Updated 2 days ago', amount: formatMoney(1000000), amountSub: '4.0% APY' }),
        listRow({ iconName: 'trending-up', color: 'indigo', title: 'Demo Brokerage', subtitle: '3 holdings', amount: formatMoney(850000), amountSub: `▲ ${formatMoney(12000, { sign: 'always' })} today`, amountSubTone: 'positive', onClick: () => {} }),
        listRow({ iconName: 'house', color: 'debt', title: 'Demo Mortgage', subtitle: 'Paid off 12%', amount: formatMoney(-20000000), amountSub: `▼ ${MINUS}$45.00 today`, amountSubTone: 'negative', onClick: () => {} }),
        listRow({ iconName: 'utensils', color: 'orange', title: 'Demo Dining out', subtitle: '12 Dec · Demo cafe', amount: formatMoney(2450), amountSub: '$4 left', amountSubTone: 'warning' }),
      ),

      sectionHeader('Category colours'),
      h('div', { class: 'chip-row' }, CATEGORY_COLORS.map((c) => iconTile('shopping-cart', c)), iconTile('landmark', 'debt')),

      sectionHeader('Chips'),
      chipRow(chip('$188 left', 'positive'), chip('$4 left', 'warning'), chip('$36 over', 'negative'), chip('Neutral')),

      sectionHeader('Segmented control'),
      segmented({ label: 'Sample', options: [{ value: 'a', label: 'Weekly' }, { value: 'b', label: 'Monthly' }, { value: 'c', label: 'Yearly' }], selected: 'b' }),

      sectionHeader('Empty state'),
      emptyState({ title: 'No transactions this month yet', text: 'Tap + to add one.' }),

      sectionHeader('Sheets and confirmations'),
      h('div', { class: 'chip-row' },
        button('Open sample sheet', { onClick: () => sampleSheet(result) }),
        button('Confirm', {
          secondary: true,
          onClick: async () => {
            const ok = await confirmAction({ message: 'Delete this sample?', confirmLabel: 'Delete' });
            result.textContent = ok ? 'Confirmed.' : 'Cancelled.';
          },
        })),
      result,
    );
  },
};
