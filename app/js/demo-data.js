// Obviously fictional demo data for local development only. Never real figures.
// Built from a fixed pattern (no randomness) relative to `today`, so it always
// fills the current and previous two months. Later build steps extend it.
import { toISODate, monthKey, addMonths, dayInMonth } from './dates.js';
import { newId } from './records.js';

const CATEGORIES = [
  // name, kind, demo budget (cents) or null, colour, icon
  ['Groceries', 'expense', 60000, 'green', 'shopping-cart'],
  ['Dining out', 'expense', 25000, 'orange', 'utensils'],
  ['Housing', 'expense', 150000, 'indigo', 'house'],
  ['Utilities', 'expense', 20000, 'blue', 'zap'],
  ['Transport', 'expense', 15000, 'purple', 'car'],
  ['Health', 'expense', null, 'teal', 'heart'],
  ['Shopping', 'expense', 20000, 'pink', 'shopping-bag'],
  ['Entertainment', 'expense', 10000, 'amber', 'film'],
  ['Subscriptions', 'expense', 5000, 'blue', 'repeat'],
  ['Gifts', 'expense', null, 'pink', 'gift'],
  ['Other', 'expense', null, 'indigo', 'ellipsis'],
  ['Salary', 'income', null, 'green', 'briefcase'],
  ['Other income', 'income', null, 'teal', 'ellipsis'],
  ['Savings', 'saving', null, 'green', 'piggy-bank'],
  ['Investments', 'saving', null, 'indigo', 'trending-up'],
];

// Per month: [category name, day of month, amount in cents, note]
const MONTH_PATTERN = [
  ['Salary', 1, 400000, 'Demo paycheck'],
  ['Housing', 1, 150000, 'Demo rent'],
  ['Groceries', 3, 8765, 'Demo groceries'],
  ['Dining out', 5, 2450, 'Demo cafe'],
  ['Utilities', 7, 11111, 'Demo power bill'],
  ['Subscriptions', 8, 1599, 'Demo streaming'],
  ['Groceries', 10, 12345, 'Demo groceries'],
  ['Transport', 12, 4500, 'Demo fuel'],
  ['Entertainment', 14, 3200, 'Demo cinema'],
  ['Salary', 15, 400000, 'Demo paycheck'],
  ['Savings', 15, 50000, 'Demo savings transfer'],
  ['Investments', 16, 25000, 'Demo investing'],
  ['Groceries', 17, 9999, 'Demo groceries'],
  ['Shopping', 19, 5678, 'Demo shoes'],
  ['Health', 21, 3000, 'Demo pharmacy'],
  ['Dining out', 23, 4321, 'Demo dinner'],
  ['Groceries', 24, 11000, 'Demo groceries'],
  ['Gifts', 26, 2500, 'Demo gift'],
  ['Other income', 28, 10000, 'Demo refund'],
];

const ACCOUNTS = [
  // name, type, APY percent (savings only), balances (cents) for 2 months ago, last month, this month
  ['Demo Checking', 'checking', null, [250000, 310000, 280000]],
  ['Demo Savings', 'savings', 4, [1000000, 1050000, 1100000]],
  ['Demo Car Loan', 'loan', null, [900000, 880000, 860000]],
];

/** Builds the demo records (without timestamps; db.js adds those). */
export function buildDemoData(today = new Date()) {
  const todayISO = toISODate(today);
  const thisMonth = monthKey(todayISO);

  const categories = CATEGORIES.map(([name, kind, budgetCents, color, icon], sortOrder) => ({
    id: newId(), name, kind, budgetCents, color, icon, sortOrder, archived: false,
  }));
  const byName = new Map(categories.map((c) => [c.name, c.id]));

  const transactions = [];
  for (const offset of [-2, -1, 0]) {
    const month = addMonths(thisMonth, offset);
    for (const [categoryName, day, amountCents, note] of MONTH_PATTERN) {
      const date = dayInMonth(month, day);
      if (date > todayISO) continue; // nothing in the future
      transactions.push({ id: newId(), date, amountCents, categoryId: byName.get(categoryName), note, recurringId: null });
    }
  }

  const accounts = [];
  const balances = [];
  ACCOUNTS.forEach(([name, type, apyPercent, history], sortOrder) => {
    const account = { id: newId(), name, type, apyPercent, sortOrder, archived: false };
    accounts.push(account);
    history.forEach((balanceCents, i) => {
      const month = addMonths(thisMonth, i - 2);
      const date = i === 2 ? todayISO : dayInMonth(month, 28);
      balances.push({ id: newId(), accountId: account.id, date, balanceCents });
    });
  });

  return { categories, transactions, accounts, balances };
}
