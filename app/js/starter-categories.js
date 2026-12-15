// Generic starter categories added on first run (no budgets). No imports from the
// database layer, so the schema migration can use it.
import { stamp } from './records.js';

// Colours are spread so neighbouring tiles in the 2-column Budget grid (side by side
// and above/below) differ.
export const STARTER_CATEGORIES = [
  // name, kind, colour, icon
  ['Groceries', 'expense', 'green', 'shopping-cart'],
  ['Dining out', 'expense', 'orange', 'utensils'],
  ['Housing', 'expense', 'indigo', 'house'],
  ['Utilities', 'expense', 'blue', 'zap'],
  ['Transport', 'expense', 'purple', 'car'],
  ['Health', 'expense', 'teal', 'heart'],
  ['Shopping', 'expense', 'pink', 'shopping-bag'],
  ['Entertainment', 'expense', 'amber', 'film'],
  ['Subscriptions', 'expense', 'blue', 'repeat'],
  ['Gifts', 'expense', 'pink', 'gift'],
  ['Other', 'expense', 'indigo', 'ellipsis'],
  ['Salary', 'income', 'green', 'briefcase'],
  ['Other income', 'income', 'teal', 'ellipsis'],
  ['Savings', 'saving', 'green', 'piggy-bank'],
  ['Investments', 'saving', 'indigo', 'trending-up'],
];

/** Starter category records, ready to save (ids and timestamps set). */
export function starterCategories(now = new Date()) {
  return STARTER_CATEGORIES.map(([name, kind, color, icon], sortOrder) => stamp({
    name, kind, budgetCents: null, color, icon, sortOrder, archived: false,
  }, now));
}

export const CARD_PAYMENT_NAME = 'Card payment';

/**
 * The built-in "Card payment" category (kind 'transfer': pays off a credit card and
 * isn't spending). Added by schema migration v4, and with the starter categories.
 */
export function cardPaymentCategory(now = new Date()) {
  return stamp({
    name: CARD_PAYMENT_NAME, kind: 'transfer', budgetCents: null, color: 'indigo',
    icon: 'credit-card', sortOrder: 0, archived: false,
  }, now);
}
