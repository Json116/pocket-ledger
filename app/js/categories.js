// Categories: starter set, kinds and ordering. Stored in IndexedDB (store "categories").
import { getAll, getAllByIndex, put, writeMany } from './db.js';
import { STORES } from './schema.js';
import { CATEGORY_COLORS } from './ui/components.js';
export { STARTER_CATEGORIES, starterCategories } from './starter-categories.js';

// 'transfer' is only the built-in Card payment category (not spending; see cards.js).
export const CATEGORY_KINDS = ['expense', 'income', 'saving', 'transfer'];
/** Kinds a category can be given in Manage categories. */
export const EDITABLE_KINDS = ['expense', 'income', 'saving'];
export const KIND_LABELS = { expense: 'Expense', income: 'Income', saving: 'Saving', transfer: 'Card payment' };

/** Categories in display order: kind (expense, income, saving), then sortOrder, then name. */
export function sortCategories(categories) {
  return [...categories].sort((a, b) =>
    CATEGORY_KINDS.indexOf(a.kind) - CATEGORY_KINDS.indexOf(b.kind)
    || (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
    || a.name.localeCompare(b.name));
}

/**
 * Categories for the transaction picker: the most recently used first (by transaction
 * date, then when it was entered), then the rest in display order. Archived categories
 * are left out, except `keepId` (the category of the transaction being edited), and so
 * is Card payment while there are no cards (hasCards false).
 */
export function categoriesForPicker(categories, transactions, keepId = null, { hasCards = true } = {}) {
  const usable = categories.filter((c) => (!c.archived || c.id === keepId) && (hasCards || c.kind !== 'transfer' || c.id === keepId));
  const lastUsed = new Map();
  for (const t of transactions) {
    const key = `${t.date}|${t.createdAt ?? ''}`;
    if (!lastUsed.has(t.categoryId) || key > lastUsed.get(t.categoryId)) lastUsed.set(t.categoryId, key);
  }
  const used = usable.filter((c) => lastUsed.has(c.id))
    .sort((a, b) => (lastUsed.get(b.id) > lastUsed.get(a.id) ? 1 : -1));
  const unused = sortCategories(usable.filter((c) => !lastUsed.has(c.id)));
  return [...used, ...unused];
}

/** All categories, in display order. */
export async function loadCategories() {
  return sortCategories(await getAll(STORES.categories));
}

export const NAME_MAX_LENGTH = 40;

// Icons a category can use (all in icons/icons.svg).
export const CATEGORY_ICONS = [
  'shopping-cart', 'utensils', 'house', 'zap', 'car', 'heart', 'shopping-bag',
  'film', 'repeat', 'gift', 'briefcase', 'piggy-bank', 'trending-up', 'ellipsis', 'credit-card',
];

/**
 * Checks a category before saving. Returns null if valid, or { field, message } where
 * field is 'name', 'budget', 'kind', 'color' or 'icon'.
 * budgetCents: null for no budget; undefined if what was typed isn't an amount.
 * others: every other category (for the unique-name check, case ignored).
 */
export function validateCategory({ name, kind, budgetCents, color, icon }, others) {
  const fail = (field, message) => ({ field, message });
  const trimmed = (name ?? '').trim();
  if (!trimmed) return fail('name', 'Enter a name.');
  if (trimmed.length > NAME_MAX_LENGTH) return fail('name', `Keep the name under ${NAME_MAX_LENGTH} characters.`);
  if (others.some((c) => c.name.trim().toLowerCase() === trimmed.toLowerCase())) {
    return fail('name', `There is already a category called “${trimmed}”.`);
  }
  if (!CATEGORY_KINDS.includes(kind)) return fail('kind', 'Choose expense, income or saving.');
  if (budgetCents !== null) {
    if (kind !== 'expense') return fail('budget', 'Only expense categories have budgets.');
    if (!(Number.isSafeInteger(budgetCents) && budgetCents > 0)) return fail('budget', 'The budget must be an amount more than zero, or left empty.');
  }
  if (!CATEGORY_COLORS.includes(color)) return fail('color', 'Choose a colour.');
  if (!CATEGORY_ICONS.includes(icon)) return fail('icon', 'Choose an icon.');
  return null;
}

/** Defaults for a new category: the least used colour (first in the set on a tie). */
export function newCategoryDefaults(categories) {
  const active = categories.filter((c) => !c.archived);
  const uses = (color) => active.filter((c) => c.color === color).length;
  const color = CATEGORY_COLORS.reduce((best, c) => (uses(c) < uses(best) ? c : best), CATEGORY_COLORS[0]);
  return { name: '', kind: 'expense', budgetCents: null, color, icon: 'ellipsis', archived: false };
}

/** The next sort order: after every existing category. */
export function nextSortOrder(categories) {
  return categories.reduce((max, c) => Math.max(max, c.sortOrder ?? 0), -1) + 1;
}

/**
 * Moves a category one place up (-1) or down (+1) among the active categories of the
 * same kind. Returns the categories whose sortOrder changed (with the new value), or []
 * if it can't move. Sort orders of that kind are renumbered to keep them tidy.
 */
export function moveCategory(categories, id, direction) {
  const target = categories.find((c) => c.id === id);
  if (!target || target.archived) return [];
  const group = sortCategories(categories.filter((c) => c.kind === target.kind && !c.archived));
  const from = group.findIndex((c) => c.id === id);
  const to = from + direction;
  if (to < 0 || to >= group.length) return [];
  const slots = group.map((c) => c.sortOrder ?? 0).sort((a, b) => a - b);
  // Keep the group's existing slot numbers when they are distinct, so other kinds are unaffected.
  const distinct = new Set(slots).size === slots.length;
  const order = [...group];
  [order[from], order[to]] = [order[to], order[from]];
  return order
    .map((c, i) => ({ ...c, sortOrder: distinct ? slots[i] : i }))
    .filter((c) => c.sortOrder !== group.find((g) => g.id === c.id).sortOrder);
}

/** Saves a new or changed category (name trimmed). Returns the saved record. */
export function saveCategory(category) {
  return put(STORES.categories, { ...category, name: category.name.trim() });
}

/** Saves several categories at once (reordering). */
export function saveCategories(list) {
  return writeMany(list.map((c) => ({ store: STORES.categories, put: c })));
}

/** Transactions and recurring items that use a category. */
export async function categoryUsage(id) {
  const [transactions, recurring] = await Promise.all([
    getAllByIndex(STORES.transactions, 'categoryId', id),
    getAll(STORES.recurring),
  ]);
  return { transactions, recurring: recurring.filter((r) => r.categoryId === id) };
}

/**
 * Deletes a category. If anything still uses it, moveToId must name another category:
 * its transactions and recurring items move there first, all in one step.
 */
export async function deleteCategory(id, moveToId = null) {
  const { transactions, recurring } = await categoryUsage(id);
  const used = transactions.length + recurring.length;
  if (used && (!moveToId || moveToId === id)) throw new Error('Move this category’s transactions to another category first.');
  await writeMany([
    ...transactions.map((t) => ({ store: STORES.transactions, put: { ...t, categoryId: moveToId } })),
    ...recurring.map((r) => ({ store: STORES.recurring, put: { ...r, categoryId: moveToId } })),
    { store: STORES.categories, delete: id },
  ]);
}
