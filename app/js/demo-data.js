// Obviously fictional demo data for local development only. Never real figures.
// Built from a fixed pattern (no randomness) relative to `today`, so it always
// fills the current and previous two months. Later build steps extend it.
import { toISODate, monthKey, addMonths, dayInMonth, addDays } from './dates.js';
import { recurringTransactionId } from './recurring.js';
import { newId } from './records.js';
import { STARTER_CATEGORIES, cardPaymentCategory } from './starter-categories.js';
import { position, sharesValue } from './investments.js';

// Demo budgets (cents) for some starter categories; the rest have none.
const DEMO_BUDGETS = {
  Groceries: 60000, 'Dining out': 25000, Housing: 150000, Utilities: 20000, Transport: 15000,
  Shopping: 20000, Entertainment: 10000, Subscriptions: 5000,
};

// Per month: [category name, day of month, amount in cents, note, paid with the demo card?]
const MONTH_PATTERN = [
  ['Salary', 1, 400000, 'Demo paycheck'],
  ['Housing', 1, 150000, 'Demo rent'],
  ['Groceries', 3, 8765, 'Demo groceries'],
  ['Dining out', 5, 2450, 'Demo cafe', true],
  ['Utilities', 7, 11111, 'Demo power bill'],
  ['Subscriptions', 8, 1599, 'Demo streaming', true],
  ['Groceries', 10, 12345, 'Demo groceries'],
  ['Transport', 12, 4500, 'Demo fuel'],
  ['Entertainment', 14, 3200, 'Demo cinema', true],
  ['Salary', 15, 400000, 'Demo paycheck'],
  ['Savings', 15, 50000, 'Demo savings transfer'],
  ['Investments', 16, 25000, 'Demo investing'],
  ['Groceries', 17, 9999, 'Demo groceries'],
  ['Shopping', 19, 5678, 'Demo shoes', true],
  ['Card payment', 20, 15000, 'Demo card payment', true],
  ['Health', 21, 3000, 'Demo pharmacy'],
  ['Dining out', 23, 4321, 'Demo dinner', true],
  ['Groceries', 24, 11000, 'Demo groceries'],
  ['Gifts', 26, 2500, 'Demo gift'],
  ['Other income', 28, 10000, 'Demo refund'],
];

const RECURRING = [
  // name, category, amount (cents), frequency, day of month (monthly)
  ['Demo rent', 'Housing', 150000, 'monthly', 1],
  ['Demo streaming', 'Subscriptions', 1599, 'monthly', 8],
  ['Demo insurance', 'Other', 60000, 'yearly', null],
];

const ACCOUNTS = [
  // name, type, APY percent (savings only), balances (cents) for 2 months ago, last month, this month
  ['Demo Checking', 'checking', null, [250000, 310000, 280000]],
  ['Demo Savings', 'savings', 4, [1000000, 1050000, 1100000]],
  ['Demo Car Loan', 'loan', null, [900000, 880000, 860000]],
  ['Demo Credit Card', 'credit card', null, [38000, null, null]], // not updated since 2 months ago
  ['Demo Home', 'property', null, [42000000, null, 42500000]],
  ['Demo Mortgage', 'mortgage', null, [null, null, null]], // balance from its loan details
  ['Demo 401(k)', 'retirement', null, [null, null, null]], // balance from its holdings
];

/** Builds the demo records (without timestamps; db.js adds those). */
export function buildDemoData(today = new Date()) {
  const todayISO = toISODate(today);
  const thisMonth = monthKey(todayISO);

  const categories = STARTER_CATEGORIES.map(([name, kind, color, icon], sortOrder) => ({
    id: newId(), name, kind, budgetCents: DEMO_BUDGETS[name] ?? null, color, icon, sortOrder, archived: false,
  }));
  const { createdAt, updatedAt, ...cardPayment } = cardPaymentCategory(today);
  categories.push({ ...cardPayment, id: newId() });
  const byName = new Map(categories.map((c) => [c.name, c.id]));
  const cardId = newId(); // the demo credit card's account id

  // Recurring items: two monthly ones that match the pattern below (their past
  // transactions are marked as theirs) and a yearly one due in 20 days.
  const recurring = RECURRING.map(([name, categoryName, amountCents, frequency, day]) => {
    let nextDueDate;
    if (frequency === 'monthly') {
      nextDueDate = dayInMonth(thisMonth, day);
      if (nextDueDate <= todayISO) nextDueDate = dayInMonth(addMonths(thisMonth, 1), day);
    } else {
      nextDueDate = addDays(todayISO, 20);
    }
    const cardAccountId = name === 'Demo streaming' ? cardId : null;
    return { id: newId(), name, amountCents, categoryId: byName.get(categoryName), frequency, nextDueDate, startDate: nextDueDate, active: true, cardAccountId };
  });
  const recurringByName = new Map(recurring.map((r) => [r.name, r]));

  const transactions = [];
  for (const offset of [-2, -1, 0]) {
    const month = addMonths(thisMonth, offset);
    for (const [categoryName, day, amountCents, note, onCard] of MONTH_PATTERN) {
      const date = dayInMonth(month, day);
      if (date > todayISO) continue; // nothing in the future
      const item = recurringByName.get(note);
      transactions.push({
        id: item ? recurringTransactionId(item.id, date) : newId(),
        date, amountCents, categoryId: byName.get(categoryName), note, recurringId: item?.id ?? null,
        cardAccountId: onCard ? cardId : null,
      });
    }
  }

  const accounts = [];
  const balances = [];
  ACCOUNTS.forEach(([name, type, apyPercent, history], sortOrder) => {
    const account = { id: type === 'credit card' ? cardId : newId(), name, type, apyPercent, sortOrder, archived: false };
    accounts.push(account);
    history.forEach((balanceCents, i) => {
      if (balanceCents == null) return;
      const month = addMonths(thisMonth, i - 2);
      const date = i === 2 ? todayISO : dayInMonth(month, 28);
      balances.push({ id: newId(), accountId: account.id, date, balanceCents });
    });
  });

  // Made-up loan: $300,000 at 6.5% for 30 years, first payment two years ago, one extra payment.
  const home = accounts.find((a) => a.name === 'Demo Home');
  const mortgageAccount = accounts.find((a) => a.name === 'Demo Mortgage');
  const firstPaymentDate = dayInMonth(addMonths(thisMonth, -24), 1);
  const mortgages = [{
    id: newId(), accountId: mortgageAccount.id, principalCents: 30000000, ratePercent: 6.5, termMonths: 360,
    firstPaymentDate, paymentCents: 189620, escrowCents: 40000, propertyAccountId: home.id,
    extraPayments: [{ date: dayInMonth(addMonths(thisMonth, -6), 15), amountCents: 500000 }],
  }];

  // Made-up investments: two live-priced tickers (valued at their last trade until
  // live prices exist), a manual fund in the demo 401(k), and one sold holding.
  const month = (offset, day) => dayInMonth(addMonths(thisMonth, offset), day);
  const retirement = accounts.find((a) => a.name === 'Demo 401(k)');
  const holdingDefs = [
    ['DEMOA', 'live', null, null, [['buy', month(-2, 5), 10, 10000, 100], ['buy', month(-1, 5), 5, 11000, 100], ['sell', month(0, 1), 3, 12000, 100]]],
    ['DEMOB', 'live', null, null, [['buy', month(-2, 6), 20, 5000, 0], ['split', month(-1, 10), 2, 1]]],
    ['Demo Target Fund', 'manual', retirement.id, 2740, [['buy', month(-2, 1), 100, 2500, 0], ['dividend', month(-1, 1), 1.5, 2600, 0]]],
    ['DEMOC', 'live', null, null, [['buy', month(-2, 8), 4, 3000, 0], ['sell', month(-1, 8), 4, 2750, 0]]],
  ];
  const holdings = [];
  const trades = [];
  holdingDefs.forEach(([ticker, priceSource, accountId, manualPriceCents, list], sortOrder) => {
    const holding = { id: newId(), ticker, priceSource, accountId, sortOrder, archived: false };
    if (manualPriceCents) Object.assign(holding, { manualPriceCents, manualPriceDate: todayISO });
    holdings.push(holding);
    for (const [type, date, a, b, fees] of list) {
      if (date > todayISO) continue;
      trades.push(type === 'split'
        ? { id: newId(), holdingId: holding.id, type, date, ratioTo: a, ratioFrom: b }
        : { id: newId(), holdingId: holding.id, type, date, sharesMicro: Math.round(a * 1000000), priceCents: b, feesCents: fees });
    }
  });

  // Made-up daily snapshots from the first demo trade until yesterday (today's is
  // written by the app): invested from the demo trades, value in a fixed wave that
  // settles onto the demo holdings' value, and a made-up net worth around it. Not real
  // history of any kind.
  const snapshots = [];
  const firstDay = trades.map((t) => t.date).sort()[0];
  const days = firstDay ? Math.max(0, Math.round((new Date(`${todayISO}T00:00`) - new Date(`${firstDay}T00:00`)) / 86400000)) : 0;
  for (let i = 0; i < days; i += 1) {
    const date = addDays(firstDay, i);
    const pos = holdings.map((h) => position(trades.filter((t) => t.holdingId === h.id && t.date <= date)));
    const investedCents = pos.reduce((sum, p) => sum + p.costBasisCents, 0);
    const lastPrices = pos.map((p) => p.lastTrade?.priceCents ?? 0);
    const tradeValue = pos.reduce((sum, p, k) => sum + sharesValue(p.sharesMicro, lastPrices[k]), 0);
    const left = 1 - i / Math.max(days, 1); // 1 at the start, nearly 0 by yesterday
    const wave = 1 - 0.1 * left + 0.04 * Math.sin(i / 5) * left;
    const portfolioCents = Math.round(Math.max(tradeValue, investedCents) * wave);
    const assetsCents = 48000000 + portfolioCents + i * 1500;
    const liabilitiesCents = 29500000 - i * 2500;
    snapshots.push({ date, netWorthCents: assetsCents - liabilitiesCents, assetsCents, liabilitiesCents, portfolioCents, investedCents });
  }

  return { categories, transactions, recurring, accounts, balances, mortgages, holdings, trades, snapshots };
}
