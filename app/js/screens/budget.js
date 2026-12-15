// Budget tab: month switcher, the month's summary (spent against the total budget,
// income, saved, left over), the category grid with budget bars, and the month's
// transactions. Add, edit and delete transactions in a sheet; tap a tile to see that
// category's transactions. "Manage" opens the categories screen.
import { h, icon, setChildren } from '../ui/dom.js';
import {
  screenHeader, monthSwitcher, emptyState, card, sectionHeader, listGroup, listRow,
  chip, chipRow, stackedBar, formError, fieldRow, amountInput, textInput, dateInput, selectInput,
  categoryTile, categoryGrid, footnote,
} from '../ui/components.js';
import { budgetGrid, budgetStatus, barPercent, hasBudget } from '../budgets.js';
import { monthsEnding, monthlyTotals, niceScale } from '../budget-charts.js';
import { horizontalBars, pairedBars } from '../ui/charts.js';
import { openSheet } from '../ui/sheet.js';
import { toISODate, monthKey, addMonths, formatMonthShort, formatMonthName } from '../dates.js';
import { formatDay, formatWeekday, formatDaysAway, rowAmount } from '../format.js';
import { loadRecurring, upcoming, UPCOMING_DAYS } from '../recurring.js';
import { openRecurringSheet } from './recurring.js';
import { cardFields } from './card-fields.js';
import { cardChoices, lastCardUsed, validateCard } from '../cards.js';
import { loadAccounts } from '../accounts.js';
import { formatMoney, formatMoneyCompact, parseMoney, centsToDecimalString } from '../money.js';
import { loadCategories, categoriesForPicker } from '../categories.js';
import {
  loadMonthTransactions, loadRecentTransactions, loadTransactionsBetween, summarize, validateTransaction,
  saveTransaction, deleteTransaction, NOTE_MAX_LENGTH,
} from '../transactions.js';

let month = monthKey(toISODate());
let currentView = null;
let drawToken = 0;
// Categories and recent transactions from the last draw, so the add sheet can open
// within the tap (iOS only opens the keypad for focus inside a user gesture).
let pickerData = null;
let navigateTo = null;
// Card names by account id (all cards, archived too), for transaction rows.
let cardNames = new Map();

const whole = { cents: false };
const MAX_UPCOMING_ROWS = 8;

/** Whole dollars, except amounts under $1 (so "$0.40 left" never shows as "$0 left"). */
function shortMoney(cents) {
  return formatMoney(cents, { cents: cents !== 0 && Math.abs(cents) < 100 });
}

const STATUS_TONES = { ok: 'positive', warning: 'warning', over: 'negative' };

/** "$188 left" / "$36 over", with its tone. null without a budget. */
function statusText(status) {
  if (status.state === 'none') return null;
  const text = status.state === 'over' ? `${shortMoney(-status.leftCents)} over` : `${shortMoney(status.leftCents)} left`;
  return { text, tone: STATUS_TONES[status.state] };
}

function summaryCard(summary, grid) {
  const overall = statusText(grid.status);
  return card(
    h('p', { class: 'card-label' }, `Spent in ${formatMonthName(month)}`),
    h('p', { class: 'summary-value num' },
      formatMoney(summary.spentCents, whole),
      grid.totalBudgetCents > 0 ? h('span', { class: 'summary-of' }, ` of ${formatMoney(grid.totalBudgetCents, whole)}`) : null),
    summary.spentCents > 0 ? stackedBar(
      summary.spending.map((s) => ({
        color: s.category?.color ?? 'indigo',
        value: s.spentCents,
        label: `${s.category?.name ?? 'Unknown'} ${formatMoney(s.spentCents)}`,
      })),
      { label: `Spending by category: ${summary.spending.map((s) => `${s.category?.name ?? 'Unknown'} ${formatMoney(s.spentCents, whole)}`).join(', ')}` },
    ) : null,
    chipRow(
      overall ? chip(`${overall.text} · ${grid.status.percentUsed}% used`, overall.tone) : null,
      chip(`Income ${formatMoney(summary.incomeCents, whole)}`),
      chip(`Saved ${formatMoney(summary.savedCents, whole)}`),
      chip(`Left over ${formatMoney(summary.leftOverCents, whole)}`),
    ),
  );
}

function budgetSection(grid, categories) {
  const tiles = grid.tiles.map(({ category, spentCents, status }) => categoryTile({
    iconName: category.icon,
    color: category.color,
    name: category.name,
    status: statusText(status),
    amount: shortMoney(spentCents),
    budget: formatMoney(category.budgetCents, whole),
    bar: barPercent(spentCents, category.budgetCents),
    over: status.state === 'over',
    onClick: () => openCategorySheet({ title: category.name, categoryIds: new Set([category.id]), budgetCents: category.budgetCents }),
  }));
  if (grid.unbudgeted.spentCents > 0) {
    tiles.push(categoryTile({
      iconName: 'ellipsis',
      color: null,
      name: 'Unbudgeted',
      status: { text: 'No budget', tone: 'muted' },
      amount: shortMoney(grid.unbudgeted.spentCents),
      onClick: () => openCategorySheet({ title: 'Unbudgeted', categoryIds: grid.unbudgeted.categoryIds, budgetCents: null }),
    }));
  }
  const manage = { text: 'Manage', onClick: () => navigateTo?.('categories') };
  if (!grid.tiles.length && !tiles.length) {
    return [sectionHeader('Categories', manage),
      emptyState({ title: 'No budgets yet', text: 'Tap Manage to set a monthly budget for a category.' })];
  }
  return [
    sectionHeader('Categories', manage),
    categoryGrid(tiles),
    grid.tiles.length ? null : footnote('Tap Manage to set monthly budgets.'),
  ];
}

function transactionRow(t, categoriesById, onChange) {
  const category = categoriesById.get(t.categoryId);
  const name = category?.name ?? 'Unknown category';
  const kind = category?.kind ?? 'expense';
  const cardName = t.cardAccountId ? cardNames.get(t.cardAccountId) : null;
  // Date first: on a narrow phone it's the end (the category, also shown by the icon) that's cut.
  const parts = kind === 'transfer'
    ? [formatDay(t.date), cardName ? `To ${cardName}` : null]
    : [formatDay(t.date), t.note ? name : null];
  return listRow({
    iconName: category?.icon ?? 'ellipsis',
    color: category?.color ?? 'indigo',
    title: t.note || name,
    subtitle: [
      parts.filter(Boolean).join(' · '),
      t.recurringId ? h('span', { class: 'recurring-mark', role: 'img', 'aria-label': 'Recurring', title: 'Recurring' }, icon('repeat', 'icon icon-inline')) : null,
    ],
    amount: rowAmount(t.amountCents, kind),
    // An expense paid by card names the card under the amount.
    amountSub: kind === 'income' ? 'Income' : kind === 'saving' ? 'Saved' : kind === 'transfer' ? 'Card payment' : cardName,
    amountSubTone: kind === 'income' ? 'positive' : 'muted',
    onClick: () => openTransactionSheet(t, { onChange }),
  });
}

/** Recurring items due in the next 30 days (from today, whatever month is shown). */
function upcomingSection(items, categoriesById, categories) {
  const today = toISODate();
  const link = { text: 'Recurring', onClick: () => navigateTo?.('recurring') };
  if (!items.length) {
    return [sectionHeader('Upcoming', link),
      emptyState({ title: 'Nothing recurring yet', text: 'Tap Recurring to add rent, paychecks or subscriptions.' })];
  }
  const next = upcoming(items, today);
  if (!next.length) {
    return [sectionHeader('Upcoming', link), emptyState({ title: `Nothing due in the next ${UPCOMING_DAYS} days`, text: null })];
  }
  const shown = next.slice(0, MAX_UPCOMING_ROWS);
  return [
    sectionHeader('Upcoming', link),
    listGroup(shown.map(({ item, date }) => {
      const category = categoriesById.get(item.categoryId);
      return listRow({
        iconName: category?.icon ?? 'repeat',
        color: category?.color ?? 'indigo',
        title: item.name,
        subtitle: formatWeekday(date),
        amount: rowAmount(item.amountCents, category?.kind ?? 'expense'),
        amountSub: formatDaysAway(date, today),
        onClick: () => openRecurringSheet(item, { categories, cards: pickerData?.cards ?? [], onSaved: () => currentView && draw(currentView) }),
      });
    })),
    next.length > shown.length ? footnote(`And ${next.length - shown.length} more in the next ${UPCOMING_DAYS} days.`) : null,
  ];
}

// One-letter month labels (J F M …) fit 12 months on the narrowest phone; the readout
// line and screen-reader labels give the full month.
const narrowMonth = new Intl.DateTimeFormat('en-US', { month: 'narrow' });

/** Spending by category this month: horizontal bars, largest first. */
function spendingChart(summary) {
  const header = sectionHeader('Spending by category');
  if (!summary.spentCents) return [header, emptyState({ title: `No spending in ${formatMonthName(month)}`, text: null })];
  const rows = summary.spending.map((s) => {
    const name = s.category?.name ?? 'Unknown category';
    return {
      name,
      color: s.category?.color ?? 'indigo',
      amount: formatMoney(s.spentCents),
      detail: `${Math.round((s.spentCents * 100) / summary.spentCents)}%`,
      value: s.spentCents,
      onClick: () => openCategorySheet({
        title: name,
        categoryIds: new Set([s.categoryId]),
        budgetCents: s.category && hasBudget(s.category) ? s.category.budgetCents : null,
      }),
    };
  });
  return [header, card(horizontalBars(rows, { label: `Spending by category in ${formatMonthName(month)}` }))];
}

/** Income and spending for the 12 months ending with the month shown. */
function trendChart(totals) {
  const scale = niceScale(Math.max(...totals.map((t) => Math.max(t.incomeCents, t.spentCents))));
  const points = totals.map((t) => {
    const [y, m] = t.month.split('-').map(Number);
    return {
      label: narrowMonth.format(new Date(y, m - 1, 1)),
      longLabel: formatMonthShort(t.month),
      values: { income: t.incomeCents, spending: t.spentCents },
    };
  });
  return [
    sectionHeader('Last 12 months'),
    card(pairedBars({
      label: 'Income and spending, last 12 months',
      series: [
        { key: 'income', name: 'Income', className: 'series-income' },
        { key: 'spending', name: 'Spending', className: 'series-spending' },
      ],
      points,
      ticks: scale.ticks,
      tickLabel: (cents) => formatMoneyCompact(cents),
      valueLabel: (cents) => formatMoney(cents, whole),
      selected: points.length - 1,
      readout: (p) => `${p.longLabel} · Income ${formatMoney(p.values.income, whole)} · Spent ${formatMoney(p.values.spending, whole)}`,
    })),
  ];
}

/** Draws the month. Data is loaded first and swapped in at once, so nothing flickers. */
async function draw(view) {
  const token = (drawToken += 1);
  const months = monthsEnding(month, 12);
  const [categories, transactions, recent, recurringItems, yearTransactions, accounts] = await Promise.all([
    loadCategories(), loadMonthTransactions(month), loadRecentTransactions(monthKey(toISODate())), loadRecurring(),
    loadTransactionsBetween(months[0], months.at(-1)), loadAccounts(),
  ]);
  if (token !== drawToken || !view.isConnected) return; // a newer draw has started
  pickerData = { categories, recent, accounts, cards: cardChoices(accounts) };
  cardNames = new Map(accounts.filter((a) => a.type === 'credit card').map((a) => [a.id, a.name]));
  const categoriesById = new Map(categories.map((c) => [c.id, c]));
  const summary = summarize(transactions, categoriesById);
  const grid = budgetGrid(categories, transactions);

  setChildren(view,
    screenHeader({
      title: 'Budget',
      actions: [monthSwitcher({
        label: formatMonthShort(month),
        onPrevious: () => { month = addMonths(month, -1); draw(view); },
        onNext: () => { month = addMonths(month, 1); draw(view); },
      })],
    }),
    summaryCard(summary, grid),
    budgetSection(grid, categories),
    upcomingSection(recurringItems, categoriesById, categories),
    spendingChart(summary),
    trendChart(monthlyTotals(yearTransactions, categoriesById, months)),
    sectionHeader('Transactions'),
    transactions.length
      ? listGroup(transactions.map((t) => transactionRow(t, categoriesById)))
      : emptyState({ title: 'No transactions this month yet', text: 'Tap + to add one.' }),
  );
}

/**
 * A category's transactions this month (or the Unbudgeted group's), with what was
 * spent against its budget. Rows open the edit sheet; the list refreshes after changes.
 */
function openCategorySheet({ title, categoryIds, budgetCents }) {
  const sheetMonth = month;
  const content = h('div', { class: 'sheet-stack' });

  async function fill() {
    const [categories, all] = await Promise.all([loadCategories(), loadMonthTransactions(sheetMonth)]);
    const byId = new Map(categories.map((c) => [c.id, c]));
    const list = all.filter((t) => categoryIds.has(t.categoryId));
    const spent = summarize(list, byId).spentCents;
    const status = statusText(budgetStatus(spent, budgetCents));
    setChildren(content,
      chipRow(
        chip(`Spent ${formatMoney(spent)}`),
        budgetCents ? chip(`Budget ${formatMoney(budgetCents, whole)}`) : null,
        status ? chip(status.text, status.tone) : null,
      ),
      list.length
        ? listGroup(list.map((t) => transactionRow(t, byId, fill)))
        : emptyState({ title: `No transactions in ${formatMonthName(sheetMonth)}`, text: null }),
    );
  }

  openSheet({
    title: `${title} · ${formatMonthShort(sheetMonth)}`,
    cancelLabel: null,
    saveLabel: 'Done',
    onSave: () => true,
    body: content,
  });
  fill();
}

/**
 * Add (no transaction given) or edit sheet.
 * onChange: called after a save or delete (e.g. to refresh an open category sheet).
 */
function openTransactionSheet(existing = null, { onChange } = {}) {
  if (!pickerData) return; // the screen hasn't loaded yet
  const today = toISODate();
  const { categories, recent, accounts } = pickerData;
  const cards = cardChoices(accounts, existing?.cardAccountId);
  const cardIds = new Set(cards.map((c) => c.id));
  const choices = categoriesForPicker(categories, recent, existing?.categoryId, { hasCards: cards.length > 0 });
  const categoryIds = new Set(categories.map((c) => c.id));
  const categoriesById = new Map(categories.map((c) => [c.id, c]));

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
  const kindOf = (id) => categoriesById.get(id)?.kind ?? 'expense';
  const card = cardFields({
    cards, category, kindOf,
    cardAccountId: existing ? (existing.cardAccountId ?? null) : undefined,
    defaultCardId: lastCardUsed(recent, categoriesById, cardIds),
  });
  // The date is the purchase date for an expense (a card counts it from that day).
  const dateRow = fieldRow('Date', date);
  const syncDateLabel = () => { dateRow.querySelector('label').textContent = kindOf(category.value) === 'expense' ? 'Purchase date' : 'Date'; };
  category.addEventListener('change', syncDateLabel);
  syncDateLabel();

  openSheet({
    title: existing ? 'Edit transaction' : 'Add transaction',
    focus: existing ? null : amount, // opens the number keypad straight away when adding
    body: [
      listGroup(fieldRow('Amount', amount), dateRow),
      listGroup(fieldRow('Category', category), card.rows, fieldRow('Note', note)),
      error,
    ],
    onSave: async () => {
      const record = {
        ...(existing ?? {}),
        amountCents: parseMoney(amount.value),
        categoryId: category.value,
        date: date.value,
        note: note.value,
        cardAccountId: card.value(),
      };
      const message = validateTransaction(record, categoryIds);
      if (message) {
        error.textContent = message;
        error.hidden = false;
        (record.amountCents == null || record.amountCents <= 0 ? amount : date).focus();
        return false;
      }
      const cardMessage = validateCard(record.cardAccountId, card.kind(), cardIds);
      if (cardMessage) {
        error.textContent = cardMessage;
        error.hidden = false;
        card.focus();
        return false;
      }
      const saved = await saveTransaction(record);
      if (!onChange) month = monthKey(saved.date); // show the month the transaction is in
      if (currentView) await draw(currentView);
      await onChange?.();
      return true;
    },
    deleteLabel: 'Delete transaction',
    deleteMessage: 'Delete this transaction? This can’t be undone.',
    onDelete: existing ? async () => {
      await deleteTransaction(existing.id);
      if (currentView) await draw(currentView);
      await onChange?.();
    } : null,
  });
}

export default {
  addLabel: 'Add transaction',
  onAdd: () => openTransactionSheet(),
  async render(view, { navigate }) {
    currentView = view;
    navigateTo = navigate;
    await draw(view);
  },
};
