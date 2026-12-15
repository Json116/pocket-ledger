// Budget tab: month switcher, the month's summary (spent, income, saved, left over)
// and its transactions. Add, edit and delete transactions in a sheet.
// Budgets per category and the category grid arrive in build step 5.
import { h } from '../ui/dom.js';
import {
  screenHeader, monthSwitcher, emptyState, card, sectionHeader, listGroup, listRow,
  chip, chipRow, stackedBar, formError, fieldRow, amountInput, textInput, dateInput, selectInput,
} from '../ui/components.js';
import { openSheet } from '../ui/sheet.js';
import { toISODate, monthKey, addMonths, formatMonthShort, formatMonthName, fromISODate } from '../dates.js';
import { formatMoney, parseMoney, centsToDecimalString } from '../money.js';
import { loadCategories, categoriesForPicker } from '../categories.js';
import {
  loadMonthTransactions, loadRecentTransactions, summarize, validateTransaction,
  saveTransaction, deleteTransaction, NOTE_MAX_LENGTH,
} from '../transactions.js';

let month = monthKey(toISODate());
let currentView = null;
let drawToken = 0;
// Categories and recent transactions from the last draw, so the add sheet can open
// within the tap (iOS only opens the keypad for focus inside a user gesture).
let pickerData = null;

const dayFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const whole = { cents: false };

function formatDay(isoDate) {
  return dayFormat.format(fromISODate(isoDate));
}

/** Amount as shown in a row: spending "−$12.50", income "+$12.50", saving "$12.50". */
function rowAmount(cents, kind) {
  if (kind === 'income') return formatMoney(cents, { sign: 'always' });
  if (kind === 'saving') return formatMoney(cents);
  return formatMoney(-cents);
}

function summaryCard(summary) {
  return card(
    h('p', { class: 'card-label' }, `Spent in ${formatMonthName(month)}`),
    h('p', { class: 'summary-value num' }, formatMoney(summary.spentCents, whole)),
    summary.spentCents > 0 ? stackedBar(
      summary.spending.map((s) => ({
        color: s.category?.color ?? 'indigo',
        value: s.spentCents,
        label: `${s.category?.name ?? 'Unknown'} ${formatMoney(s.spentCents)}`,
      })),
      { label: `Spending by category: ${summary.spending.map((s) => `${s.category?.name ?? 'Unknown'} ${formatMoney(s.spentCents, whole)}`).join(', ')}` },
    ) : null,
    chipRow(
      chip(`Income ${formatMoney(summary.incomeCents, whole)}`),
      chip(`Saved ${formatMoney(summary.savedCents, whole)}`),
      chip(`Left over ${formatMoney(summary.leftOverCents, whole)}`),
    ),
  );
}

function transactionRow(t, categoriesById) {
  const category = categoriesById.get(t.categoryId);
  const name = category?.name ?? 'Unknown category';
  const kind = category?.kind ?? 'expense';
  return listRow({
    iconName: category?.icon ?? 'ellipsis',
    color: category?.color ?? 'indigo',
    title: t.note || name,
    subtitle: t.note ? `${name} · ${formatDay(t.date)}` : formatDay(t.date),
    amount: rowAmount(t.amountCents, kind),
    amountSub: kind === 'income' ? 'Income' : kind === 'saving' ? 'Saved' : null,
    amountSubTone: kind === 'income' ? 'positive' : 'muted',
    onClick: () => openTransactionSheet(t),
  });
}

/** Draws the month. Data is loaded first and swapped in at once, so nothing flickers. */
async function draw(view) {
  const token = (drawToken += 1);
  const [categories, transactions, recent] = await Promise.all([
    loadCategories(), loadMonthTransactions(month), loadRecentTransactions(monthKey(toISODate())),
  ]);
  if (token !== drawToken || !view.isConnected) return; // a newer draw has started
  pickerData = { categories, recent };
  const categoriesById = new Map(categories.map((c) => [c.id, c]));
  const summary = summarize(transactions, categoriesById);

  view.replaceChildren(
    screenHeader({
      title: 'Budget',
      actions: [monthSwitcher({
        label: formatMonthShort(month),
        onPrevious: () => { month = addMonths(month, -1); draw(view); },
        onNext: () => { month = addMonths(month, 1); draw(view); },
      })],
    }),
    summaryCard(summary),
    sectionHeader('Transactions'),
    transactions.length
      ? listGroup(transactions.map((t) => transactionRow(t, categoriesById)))
      : emptyState({ title: 'No transactions this month yet', text: 'Tap + to add one.' }),
  );
}

/** Add (no transaction given) or edit sheet. */
function openTransactionSheet(existing = null) {
  if (!pickerData) return; // the screen hasn't loaded yet
  const today = toISODate();
  const { categories, recent } = pickerData;
  const choices = categoriesForPicker(categories, recent, existing?.categoryId);
  const categoryIds = new Set(categories.map((c) => c.id));

  const amount = amountInput({
    name: 'amount',
    value: existing ? centsToDecimalString(existing.amountCents) : null,
  });
  const category = selectInput(
    choices.map((c) => ({ value: c.id, label: c.name })),
    { name: 'category', value: existing?.categoryId ?? choices[0]?.id },
  );
  const date = dateInput({ name: 'date', value: existing?.date ?? today, required: true });
  const note = textInput({ name: 'note', placeholder: 'Optional', maxlength: NOTE_MAX_LENGTH, value: existing?.note ?? null });
  const error = formError();

  openSheet({
    title: existing ? 'Edit transaction' : 'Add transaction',
    focus: existing ? null : amount, // opens the number keypad straight away when adding
    body: [
      listGroup(fieldRow('Amount', amount)),
      listGroup(fieldRow('Category', category), fieldRow('Date', date), fieldRow('Note', note)),
      error,
    ],
    onSave: async () => {
      const record = {
        ...(existing ?? {}),
        amountCents: parseMoney(amount.value),
        categoryId: category.value,
        date: date.value,
        note: note.value,
      };
      const message = validateTransaction(record, categoryIds);
      if (message) {
        error.textContent = message;
        error.hidden = false;
        (record.amountCents == null || record.amountCents <= 0 ? amount : date).focus();
        return false;
      }
      const saved = await saveTransaction(record);
      month = monthKey(saved.date); // show the month the transaction is in
      if (currentView) await draw(currentView);
      return true;
    },
    deleteLabel: 'Delete transaction',
    deleteMessage: 'Delete this transaction? This can’t be undone.',
    onDelete: existing ? async () => {
      await deleteTransaction(existing.id);
      if (currentView) await draw(currentView);
    } : null,
  });
}

export default {
  addLabel: 'Add transaction',
  onAdd: () => openTransactionSheet(),
  async render(view) {
    currentView = view;
    await draw(view);
  },
};
