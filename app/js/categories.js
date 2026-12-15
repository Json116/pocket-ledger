// Categories: starter set, kinds and ordering. Stored in IndexedDB (store "categories").
import { getAll } from './db.js';
import { STORES } from './schema.js';
export { STARTER_CATEGORIES, starterCategories } from './starter-categories.js';

export const CATEGORY_KINDS = ['expense', 'income', 'saving'];
export const KIND_LABELS = { expense: 'Expense', income: 'Income', saving: 'Saving' };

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
 * are left out, except `keepId` (the category of the transaction being edited).
 */
export function categoriesForPicker(categories, transactions, keepId = null) {
  const usable = categories.filter((c) => !c.archived || c.id === keepId);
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
