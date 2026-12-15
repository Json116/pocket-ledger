// Budget transactions: loading, saving and the month's totals.
// Amounts are positive integer cents; the category's kind says whether a
// transaction is spending (expense), income or money saved/invested (saving).
import { getAllByIndex, put, remove } from './db.js';
import { STORES } from './schema.js';
import { isCents, sumCents } from './money.js';
import { isISODate, addMonths } from './dates.js';

export const NOTE_MAX_LENGTH = 200;

/** First and last possible "YYYY-MM-DD" of a month key (string range for the date index). */
export function monthRange(key) {
  return [`${key}-01`, `${key}-31`];
}

/** Newest first: by date, then by when it was entered. */
export function sortTransactions(transactions) {
  return [...transactions].sort((a, b) =>
    (b.date > a.date ? 1 : b.date < a.date ? -1 : 0)
    || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
}

/**
 * Checks a transaction before saving. Returns an error message, or null if valid.
 * categoryIds: Set of existing category ids.
 */
export function validateTransaction({ amountCents, date, categoryId, note }, categoryIds) {
  if (amountCents == null) return 'Enter an amount, for example 12.50.';
  if (!isCents(amountCents) || amountCents <= 0) return 'The amount must be more than zero.';
  if (!isISODate(date)) return 'Choose a date.';
  if (!categoryId || !categoryIds.has(categoryId)) return 'Choose a category.';
  if (note != null && note.length > NOTE_MAX_LENGTH) return `Keep the note under ${NOTE_MAX_LENGTH} characters.`;
  return null;
}

/**
 * Totals for a list of transactions (normally one month).
 * categoriesById: Map of id -> category. Unknown categories count as spending.
 * Returns { incomeCents, spentCents, savedCents, leftOverCents, spending }, where
 * spending is [{ category, spentCents }] for expense categories, largest first.
 */
export function summarize(transactions, categoriesById) {
  const income = [];
  const spent = [];
  const saved = [];
  const byCategory = new Map();
  for (const t of transactions) {
    const kind = categoriesById.get(t.categoryId)?.kind ?? 'expense';
    if (kind === 'transfer') continue; // a card payment: the purchases already counted
    if (kind === 'income') income.push(t.amountCents);
    else if (kind === 'saving') saved.push(t.amountCents);
    else {
      spent.push(t.amountCents);
      byCategory.set(t.categoryId, sumCents([byCategory.get(t.categoryId) ?? 0, t.amountCents]));
    }
  }
  const incomeCents = sumCents(income);
  const spentCents = sumCents(spent);
  const savedCents = sumCents(saved);
  const spending = [...byCategory]
    .map(([categoryId, cents]) => ({ category: categoriesById.get(categoryId) ?? null, categoryId, spentCents: cents }))
    .sort((a, b) => b.spentCents - a.spentCents);
  return {
    incomeCents,
    spentCents,
    savedCents,
    leftOverCents: sumCents([incomeCents, -spentCents, -savedCents]),
    spending,
  };
}

/** A month's transactions, newest first. */
export async function loadMonthTransactions(key) {
  const [first, last] = monthRange(key);
  return sortTransactions(await getAllByIndex(STORES.transactions, 'date', IDBKeyRange.bound(first, last)));
}

/** Transactions from the start of month `fromKey` to the end of month `toKey`. */
export function loadTransactionsBetween(fromKey, toKey) {
  return getAllByIndex(STORES.transactions, 'date', IDBKeyRange.bound(monthRange(fromKey)[0], monthRange(toKey)[1]));
}

/** Transactions from the last few months (for "most recently used" categories). */
export async function loadRecentTransactions(currentKey, months = 6) {
  const [first] = monthRange(addMonths(currentKey, -months));
  return getAllByIndex(STORES.transactions, 'date', IDBKeyRange.lowerBound(first));
}

/** Saves a new or changed transaction. Returns the saved record. */
export function saveTransaction(transaction) {
  return put(STORES.transactions, transactionRecord(transaction));
}

/** The fields a transaction is saved with (cardAccountId: the card that paid, or the card a payment is for). */
export function transactionRecord({ id, createdAt, amountCents, date, categoryId, note, recurringId = null, cardAccountId = null }) {
  const trimmed = (note ?? '').trim();
  return { id, createdAt, amountCents, date, categoryId, note: trimmed || null, recurringId, cardAccountId };
}

export function deleteTransaction(id) {
  return remove(STORES.transactions, id);
}
