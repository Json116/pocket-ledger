// Recurring items (from "Recurring" on the Budget tab): rent, paychecks, subscriptions.
// Due items create their transactions automatically when the app opens.
import { setChildren } from '../ui/dom.js';
import {
  screenHeader, headerButton, sectionHeader, listGroup, listRow, footnote, emptyState, formError,
  fieldRow, fieldBlock, textInput, amountInput, selectInput, dateInput, segmented,
} from '../ui/components.js';
import { openSheet } from '../ui/sheet.js';
import { parseMoney, centsToDecimalString } from '../money.js';
import { toISODate } from '../dates.js';
import { formatDay, rowAmount } from '../format.js';
import { loadCategories, sortCategories } from '../categories.js';
import { loadAccounts } from '../accounts.js';
import { cardChoices, validateCard } from '../cards.js';
import { cardFields } from './card-fields.js';
import {
  loadRecurring, saveRecurring, deleteRecurring, runCatchUp, validateRecurring, firstOnOrAfter,
  FREQUENCIES, FREQUENCY_LABELS, RECURRING_NAME_MAX,
} from '../recurring.js';

let currentView = null;
let navigateTo = null;
let categoriesCache = [];
let cardsCache = [];
let pendingStatus = null;

function itemRow(item, categoriesById) {
  const category = categoriesById.get(item.categoryId);
  return listRow({
    iconName: category?.icon ?? 'repeat',
    color: category?.color ?? 'indigo',
    title: item.name,
    subtitle: item.active
      ? `${FREQUENCY_LABELS[item.frequency]} · next ${formatDay(item.nextDueDate)}`
      : `${FREQUENCY_LABELS[item.frequency]} · Paused`,
    amount: rowAmount(item.amountCents, category?.kind ?? 'expense'),
    amountSub: category?.name ?? 'Unknown category',
    onClick: () => openRecurringSheet(item, { categories: categoriesCache, cards: cardsCache, onSaved: refresh }),
  });
}

async function draw(view) {
  const [categories, items, accounts] = await Promise.all([loadCategories(), loadRecurring(), loadAccounts()]);
  if (!view.isConnected) return;
  categoriesCache = categories;
  cardsCache = accounts.filter((a) => a.type === 'credit card');
  const byId = new Map(categories.map((c) => [c.id, c]));
  const sorted = [...items].sort((a, b) => (a.nextDueDate < b.nextDueDate ? -1 : a.nextDueDate > b.nextDueDate ? 1 : a.name.localeCompare(b.name)));
  const active = sorted.filter((i) => i.active);
  const paused = sorted.filter((i) => !i.active);
  const status = pendingStatus ? footnote(pendingStatus, { 'aria-live': 'polite' }) : null;
  pendingStatus = null;

  setChildren(view,
    screenHeader({
      title: 'Recurring',
      leading: headerButton({ iconName: 'chevron-left', label: 'Back to Budget', onClick: () => navigateTo('budget') }),
    }),
    status,
    items.length ? null : emptyState({ title: 'Nothing recurring yet', text: 'Tap + to add rent, a paycheck or a subscription.' }),
    active.length ? [sectionHeader('Active'), listGroup(active.map((i) => itemRow(i, byId)))] : null,
    paused.length ? [sectionHeader('Paused'), listGroup(paused.map((i) => itemRow(i, byId)))] : null,
    footnote('When an item is due, its transaction is added automatically the next time you open the app, including any dates missed while it was closed.'),
  );
}

async function refresh(message) {
  if (message) pendingStatus = message;
  if (currentView?.isConnected) await draw(currentView);
}

/**
 * Add (no item given) or edit sheet. categories: all categories (archived ones are
 * offered only if the item already uses one). cards: credit card accounts.
 * onSaved(message) runs after a change.
 */
export function openRecurringSheet(existing = null, { categories, cards: allCards = [], onSaved } = {}) {
  const today = toISODate();
  const cards = cardChoices(allCards, existing?.cardAccountId);
  const cardIds = new Set(cards.map((c) => c.id));
  const choices = sortCategories(categories.filter((c) => (!c.archived || c.id === existing?.categoryId)
    && (cards.length || c.kind !== 'transfer' || c.id === existing?.categoryId)));
  const categoriesById = new Map(categories.map((c) => [c.id, c]));
  const categoryIds = new Set(categories.map((c) => c.id));
  const state = { active: existing ? existing.active : true };

  const name = textInput({ name: 'name', placeholder: 'e.g. Rent', maxlength: RECURRING_NAME_MAX, value: existing?.name ?? null });
  const amount = amountInput({ name: 'amount', value: existing ? centsToDecimalString(existing.amountCents) : null });
  const category = selectInput(choices.map((c) => ({ value: c.id, label: c.name })), { name: 'category', value: existing?.categoryId ?? choices[0]?.id });
  const frequency = selectInput(FREQUENCIES.map((f) => ({ value: f, label: FREQUENCY_LABELS[f] })), { name: 'frequency', value: existing?.frequency ?? 'monthly' });
  const date = dateInput({ name: 'date', value: existing?.nextDueDate ?? today });
  const status = segmented({
    label: 'Status',
    options: [{ value: 'active', label: 'Active' }, { value: 'paused', label: 'Paused' }],
    selected: state.active ? 'active' : 'paused',
    onChange: (value) => { state.active = value === 'active'; },
  });
  const error = formError();
  const card = cardFields({
    cards, category, kindOf: (id) => categoriesById.get(id)?.kind ?? 'expense',
    cardAccountId: existing ? (existing.cardAccountId ?? null) : undefined,
  });

  openSheet({
    title: existing ? 'Edit recurring item' : 'Add recurring item',
    focus: existing ? null : name,
    body: [
      listGroup(fieldRow('Name', name), fieldRow('Amount', amount)),
      listGroup(fieldRow('Category', category), card.rows, fieldRow('Repeats', frequency), fieldRow('Next date', date)),
      footnote('If the next date is today or earlier, its transactions are added when you save. Edits don’t change transactions already added.'),
      listGroup(fieldBlock('Status', status)),
      error,
    ],
    onSave: async () => {
      const record = {
        ...(existing ?? {}),
        name: name.value,
        amountCents: parseMoney(amount.value),
        categoryId: category.value,
        frequency: frequency.value,
        nextDueDate: date.value,
        active: state.active,
        cardAccountId: card.value(),
      };
      const problem = validateRecurring(record, categoryIds);
      if (problem) {
        error.textContent = problem.message;
        error.hidden = false;
        ({ name, amount, category, frequency, date })[problem.field]?.focus();
        return false;
      }
      const cardMessage = validateCard(record.cardAccountId, card.kind(), cardIds);
      if (cardMessage) {
        error.textContent = cardMessage;
        error.hidden = false;
        card.focus();
        return false;
      }
      const dateChanged = !existing || existing.nextDueDate !== record.nextDueDate || existing.frequency !== record.frequency;
      // The anchor keeps monthly/yearly items on the same day of the month.
      record.startDate = dateChanged ? record.nextDueDate : (existing.startDate ?? existing.nextDueDate);
      // Resuming a paused item skips the dates missed while it was paused,
      // unless a date was entered on purpose.
      if (existing && !existing.active && record.active && !dateChanged) {
        record.nextDueDate = firstOnOrAfter(record, today);
      }
      await saveRecurring(record);
      const created = await runCatchUp(today);
      await onSaved?.(created ? `Added ${created} transaction${created === 1 ? '' : 's'} from recurring items.` : null);
      return true;
    },
    deleteLabel: 'Delete recurring item',
    deleteMessage: existing ? `Delete “${existing.name}”? Transactions it already added are kept.` : null,
    onDelete: existing ? async () => {
      await deleteRecurring(existing.id);
      await onSaved?.(null);
    } : null,
  });
}

export default {
  addLabel: 'Add recurring item',
  onAdd: () => openRecurringSheet(null, { categories: categoriesCache, cards: cardsCache, onSaved: refresh }),
  async render(view, { navigate }) {
    currentView = view;
    navigateTo = navigate;
    await draw(view);
  },
};
