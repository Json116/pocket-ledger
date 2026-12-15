// Monthly budgets: per-category status and the month's budget grid. Pure functions
// (no storage), all in integer cents.
import { sumCents } from './money.js';
import { sortCategories } from './categories.js';

/** At or above this share of the budget used, the status turns to "warning". */
export const WARNING_PERCENT = 80;

/**
 * Budget status for an amount spent against a budget.
 * Returns { state, leftCents, percentUsed }:
 *   state  'none' (no budget), 'ok' (under 80% used), 'warning' (80-100%), 'over'
 *   leftCents  budget - spent (negative when over); null without a budget
 *   percentUsed  whole percent, rounded; null without a budget
 */
export function budgetStatus(spentCents, budgetCents) {
  if (budgetCents == null || budgetCents <= 0) return { state: 'none', leftCents: null, percentUsed: null };
  const leftCents = budgetCents - spentCents;
  const percentUsed = Math.round((spentCents * 100) / budgetCents);
  let state = 'ok';
  if (spentCents > budgetCents) state = 'over';
  else if (spentCents * 100 >= budgetCents * WARNING_PERCENT) state = 'warning';
  return { state, leftCents, percentUsed };
}

/** True for a category that gets its own tile: an active expense category with a budget. */
export function hasBudget(category) {
  return category.kind === 'expense' && !category.archived && category.budgetCents != null && category.budgetCents > 0;
}

/**
 * The month's budget grid.
 *   categories    all categories
 *   transactions  the month's transactions
 * Returns {
 *   tiles: [{ category, spentCents, status }] for budgeted categories, in display order,
 *   unbudgeted: { spentCents, categoryIds } spending in every other expense category
 *     (no budget, archived, or unknown),
 *   totalBudgetCents, spentCents, status (all spending against the total of all budgets)
 * }
 */
export function budgetGrid(categories, transactions) {
  const budgeted = sortCategories(categories.filter(hasBudget));
  const budgetedIds = new Set(budgeted.map((c) => c.id));
  const kindById = new Map(categories.map((c) => [c.id, c.kind]));
  const spentById = new Map();
  const unbudgeted = [];
  const unbudgetedIds = new Set(categories.filter((c) => c.kind === 'expense' && !budgetedIds.has(c.id)).map((c) => c.id));
  for (const t of transactions) {
    const kind = kindById.get(t.categoryId) ?? 'expense';
    if (kind !== 'expense') continue;
    if (budgetedIds.has(t.categoryId)) spentById.set(t.categoryId, sumCents([spentById.get(t.categoryId) ?? 0, t.amountCents]));
    else {
      unbudgeted.push(t.amountCents);
      unbudgetedIds.add(t.categoryId);
    }
  }
  const tiles = budgeted.map((category) => {
    const spentCents = spentById.get(category.id) ?? 0;
    return { category, spentCents, status: budgetStatus(spentCents, category.budgetCents) };
  });
  const unbudgetedCents = sumCents(unbudgeted);
  const totalBudgetCents = sumCents(budgeted.map((c) => c.budgetCents));
  const spentCents = sumCents([...tiles.map((t) => t.spentCents), unbudgetedCents]);
  return {
    tiles,
    unbudgeted: { spentCents: unbudgetedCents, categoryIds: unbudgetedIds },
    totalBudgetCents,
    spentCents,
    status: budgetStatus(spentCents, totalBudgetCents),
  };
}

/** Width of a budget bar, 0-100 (full when over). */
export function barPercent(spentCents, budgetCents) {
  if (!(budgetCents > 0)) return 0;
  return Math.min(100, Math.max(0, (spentCents * 100) / budgetCents));
}
