// Manage categories (from "Manage" on the Budget tab): add, rename, kind, monthly
// budget, colour, icon, reorder (▲ / ▼), archive, and delete (moving its
// transactions to another category first).
import { h, icon, setChildren } from '../ui/dom.js';
import {
  screenHeader, headerButton, sectionHeader, listGroup, listRow, footnote, emptyState, formError,
  fieldRow, fieldBlock, textInput, amountInput, selectInput, segmented, rowButton,
  colorPicker, iconPicker,
} from '../ui/components.js';
import { openSheet, confirmAction } from '../ui/sheet.js';
import { formatMoney, parseMoney, centsToDecimalString } from '../money.js';
import {
  loadCategories, sortCategories, validateCategory, newCategoryDefaults, nextSortOrder, moveCategory,
  saveCategory, saveCategories, categoryUsage, deleteCategory,
  CATEGORY_KINDS, EDITABLE_KINDS, KIND_LABELS, CATEGORY_ICONS, NAME_MAX_LENGTH,
} from '../categories.js';

const SECTION_TITLES = { expense: 'Expenses', income: 'Income', saving: 'Saving & investing', transfer: 'Card payments' };
const ICON_LABELS = {
  'shopping-cart': 'Cart', utensils: 'Fork and knife', house: 'House', zap: 'Bolt', car: 'Car',
  heart: 'Heart', 'shopping-bag': 'Bag', film: 'Film', repeat: 'Repeat', gift: 'Gift',
  briefcase: 'Briefcase', 'piggy-bank': 'Piggy bank', 'trending-up': 'Trend', ellipsis: 'Dots',
  'credit-card': 'Card',
};

let currentView = null;
let navigateTo = null;
let categoriesCache = [];

function subtitle(category) {
  if (category.archived) return `Archived · ${KIND_LABELS[category.kind]}`;
  if (category.kind === 'income') return 'Income';
  if (category.kind === 'saving') return 'Saved or invested';
  if (category.kind === 'transfer') return 'Pays off a card; not spending';
  return category.budgetCents ? `${formatMoney(category.budgetCents, { cents: false })} a month` : 'No budget';
}

function manageRow(category, { canUp, canDown, onMove }) {
  const row = listRow({
    iconName: category.icon,
    color: category.color,
    title: category.name,
    subtitle: subtitle(category),
    onClick: () => openCategorySheet(category),
  });
  if (category.archived) return row;
  const move = (direction, iconName, label, enabled) => h('button', {
    class: 'reorder-button', type: 'button', 'aria-label': `${label} ${category.name}`,
    disabled: !enabled, onClick: () => onMove(direction),
  }, icon(iconName));
  return h('div', { class: 'manage-row' }, row,
    move(-1, 'chevron-up', 'Move up', canUp),
    move(1, 'chevron-down', 'Move down', canDown));
}

async function draw(view) {
  const categories = await loadCategories();
  if (!view.isConnected) return;
  categoriesCache = categories;
  const active = categories.filter((c) => !c.archived);
  const archived = sortCategories(categories.filter((c) => c.archived));

  const sections = CATEGORY_KINDS.map((kind) => {
    const group = active.filter((c) => c.kind === kind);
    if (kind === 'transfer' && !group.length) return null; // archived, or none
    return [
      sectionHeader(SECTION_TITLES[kind]),
      group.length
        ? listGroup(group.map((c, i) => manageRow(c, {
          canUp: i > 0,
          canDown: i < group.length - 1,
          onMove: async (direction) => {
            const changed = moveCategory(categoriesCache, c.id, direction);
            if (changed.length) {
              await saveCategories(changed);
              await draw(view);
              // Keep focus on the same button so ▲ / ▼ can be tapped repeatedly.
              // At the top or bottom that button is disabled, so fall back to the other one.
              const labels = direction < 0 ? ['Move up', 'Move down'] : ['Move down', 'Move up'];
              const button = labels.map((l) => view.querySelector(`[aria-label="${CSS.escape(`${l} ${c.name}`)}"]:not(:disabled)`)).find(Boolean);
              button?.focus({ preventScroll: true });
            }
          },
        })))
        : emptyState({ title: 'None yet', text: 'Tap + to add a category.' }),
      kind === 'expense' ? footnote('Budgets are monthly. Spending in categories without a budget is grouped as Unbudgeted.') : null,
      kind === 'transfer' ? footnote('Paying a credit card bill. It lowers the card’s balance and isn’t counted as spending, because the purchases already were.') : null,
    ];
  });

  setChildren(view,
    screenHeader({
      title: 'Categories',
      leading: headerButton({ iconName: 'chevron-left', label: 'Back to Budget', onClick: () => navigateTo('budget') }),
    }),
    sections,
    archived.length ? [sectionHeader('Archived'), listGroup(archived.map((c) => manageRow(c, {})))] : null,
  );
}

async function refresh() {
  if (currentView) await draw(currentView);
}

/** Add (no category given) or edit sheet. */
function openCategorySheet(existing = null) {
  const categories = categoriesCache;
  const start = existing ?? newCategoryDefaults(categories);
  const state = { kind: start.kind, color: start.color, icon: start.icon };

  const name = textInput({ name: 'name', value: start.name || null, placeholder: 'e.g. Pets', maxlength: NAME_MAX_LENGTH });
  const budget = amountInput({
    name: 'budget', placeholder: 'None',
    value: start.budgetCents ? centsToDecimalString(start.budgetCents) : null,
  });
  const budgetGroup = listGroup(fieldRow('Monthly budget', budget));
  const budgetNote = footnote('Leave empty for no budget.');
  const showBudget = () => {
    budgetGroup.hidden = state.kind !== 'expense';
    budgetNote.hidden = state.kind !== 'expense';
  };
  const icons = iconPicker({
    icons: CATEGORY_ICONS, labels: ICON_LABELS, selected: state.icon, color: state.color,
    onChange: (value) => { state.icon = value; },
  });
  const colors = colorPicker({ selected: state.color, onChange: (value) => { state.color = value; icons.setColor(value); } });
  // The built-in Card payment category keeps its type (it can't become spending).
  const fixedKind = start.kind === 'transfer';
  const kind = segmented({
    label: 'Type',
    options: EDITABLE_KINDS.map((k) => ({ value: k, label: KIND_LABELS[k] })),
    selected: state.kind,
    onChange: (value) => { state.kind = value; showBudget(); },
  });
  const error = formError();
  showBudget();

  let sheet = null;
  const actions = existing ? [
    listGroup(rowButton(existing.archived ? 'Unarchive category' : 'Archive category', {
      onClick: async () => {
        const changes = existing.archived
          ? { archived: false, sortOrder: nextSortOrder(categories) }
          : { archived: true };
        await saveCategory({ ...existing, ...changes });
        sheet.close();
        await refresh();
      },
    })),
    footnote(existing.archived
      ? 'Archived categories are hidden from the budget and the category list when adding transactions.'
      : 'Archiving hides it from the budget and when adding transactions. Past transactions keep it.'),
    fixedKind ? null : listGroup(rowButton('Delete category', { tone: 'negative', onClick: () => startDelete(existing, () => sheet.close()) })),
  ] : [];

  sheet = openSheet({
    title: existing ? 'Edit category' : 'Add category',
    focus: existing ? null : name,
    body: [
      listGroup(fieldRow('Name', name)),
      fixedKind ? null : listGroup(fieldBlock('Type', kind)),
      budgetGroup,
      budgetNote,
      listGroup(fieldBlock('Colour', colors), fieldBlock('Icon', icons)),
      error,
      actions,
    ],
    onSave: async () => {
      const budgetText = budget.value.trim();
      const record = {
        ...start,
        name: name.value,
        kind: state.kind,
        // null = no budget; undefined = typed text that isn't an amount (rejected below)
        budgetCents: state.kind !== 'expense' || budgetText === '' ? null : (parseMoney(budgetText) ?? undefined),
        color: state.color,
        icon: state.icon,
        sortOrder: existing ? existing.sortOrder : nextSortOrder(categories),
      };
      const others = categories.filter((c) => c.id !== existing?.id);
      const problem = validateCategory(record, others);
      if (problem) {
        error.textContent = problem.message;
        error.hidden = false;
        ({ name, budget })[problem.field]?.focus();
        return false;
      }
      await saveCategory(record);
      await refresh();
      return true;
    },
  });
}

/** Delete: confirm if unused; otherwise ask where its transactions should go first. */
async function startDelete(category, closeEditSheet) {
  const { transactions, recurring } = await categoryUsage(category.id);
  const count = transactions.length + recurring.length;
  if (!count) {
    if (!(await confirmAction({ message: `Delete “${category.name}”? This can’t be undone.`, confirmLabel: 'Delete category' }))) return;
    await deleteCategory(category.id);
    closeEditSheet();
    await refresh();
    return;
  }

  // Never into Card payment: purchases would become payments.
  const targets = sortCategories(categoriesCache.filter((c) => c.id !== category.id && !c.archived && c.kind !== 'transfer'));
  const what = [
    transactions.length ? `${transactions.length} transaction${transactions.length === 1 ? '' : 's'}` : null,
    recurring.length ? `${recurring.length} recurring item${recurring.length === 1 ? '' : 's'}` : null,
  ].filter(Boolean).join(' and ');
  const target = selectInput(targets.map((c) => ({ value: c.id, label: c.name })), {
    name: 'moveTo', value: targets.find((c) => c.kind === category.kind)?.id ?? targets[0]?.id,
  });
  openSheet({
    title: 'Delete category',
    saveLabel: 'Delete',
    canSave: targets.length > 0,
    body: [
      footnote(`“${category.name}” is used by ${what}. Choose a category to move ${count === 1 ? 'it' : 'them'} to, then delete “${category.name}”.`),
      targets.length ? listGroup(fieldRow('Move to', target)) : emptyState({ title: 'No other category', text: 'Add another category first.' }),
    ],
    onSave: async () => {
      const to = targets.find((c) => c.id === target.value);
      const ok = await confirmAction({
        message: `Move ${what} to “${to.name}” and delete “${category.name}”? This can’t be undone.`,
        confirmLabel: 'Move and delete',
      });
      if (!ok) return false;
      await deleteCategory(category.id, to.id);
      closeEditSheet();
      await refresh();
      return true;
    },
  });
}

export default {
  addLabel: 'Add category',
  onAdd: () => openCategorySheet(),
  async render(view, { navigate }) {
    currentView = view;
    navigateTo = navigate;
    await draw(view);
  },
};
