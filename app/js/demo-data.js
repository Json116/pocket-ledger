// Obviously fictional demo data for local development only. Never real figures.
// Built from a fixed pattern (no randomness) relative to `today`, so it always
// fills the current and previous two months. Later build steps extend it.
import { toISODate, monthKey, addMonths, dayInMonth } from './dates.js';
import { newId } from './records.js';
import { STARTER_CATEGORIES } from './starter-categories.js';

// Demo budgets (cents) for some starter categories; the rest have none.
const DEMO_BUDGETS = {
  Groceries: 60000, 'Dining out': 25000, Housing: 150000, Utilities: 20000, Transport: 15000,
  Shopping: 20000, Entertainment: 10000, Subscriptions: 5000,
};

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

  const categories = STARTER_CATEGORIES.map(([name, kind, color, icon], sortOrder) => ({
    id: newId(), name, kind, budgetCents: DEMO_BUDGETS[name] ?? null, color, icon, sortOrder, archived: false,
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
