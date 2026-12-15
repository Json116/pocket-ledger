// Recurring items (rent, paychecks, subscriptions). When the app opens, every item that
// is due (on or before today) creates its transactions, catching up on every missed
// date, and its next due date moves forward. Never creates the same one twice.
import { getAll, getAllByIndex, writeMany, put } from './db.js';
import { STORES } from './schema.js';
import { isCents } from './money.js';
import { isISODate, toISODate, addDays, addMonths, monthKey, dayInMonth, dayOfMonth } from './dates.js';

export const FREQUENCIES = ['weekly', 'biweekly', 'monthly', 'yearly'];
export const FREQUENCY_LABELS = { weekly: 'Weekly', biweekly: 'Every 2 weeks', monthly: 'Monthly', yearly: 'Yearly' };
export const UPCOMING_DAYS = 30;
const MAX_CATCH_UP = 1000; // safety limit per item and run
export const RECURRING_NAME_MAX = 60;

/**
 * The occurrence after `date`. Monthly and yearly items keep the day of their anchor
 * date (when the item started), clamped to short months: the 31st falls on Feb 28,
 * then back on Mar 31; Feb 29 falls on Feb 28 in other years.
 */
export function nextOccurrence(date, frequency, anchorDate = date) {
  switch (frequency) {
    case 'weekly': return addDays(date, 7);
    case 'biweekly': return addDays(date, 14);
    case 'monthly': return dayInMonth(addMonths(monthKey(date), 1), dayOfMonth(anchorDate));
    case 'yearly': return dayInMonth(addMonths(monthKey(date), 12), dayOfMonth(anchorDate));
    default: throw new Error(`Unknown frequency: ${frequency}`);
  }
}

/**
 * Dates an item is due on, from its next due date up to and including today, and the
 * next due date after them. Paused items are never due.
 */
export function dueDates(item, today) {
  if (!item.active) return { dates: [], nextDueDate: item.nextDueDate };
  const dates = [];
  let date = item.nextDueDate;
  while (date <= today && dates.length < MAX_CATCH_UP) {
    dates.push(date);
    date = nextOccurrence(date, item.frequency, item.startDate);
  }
  return { dates, nextDueDate: date };
}

/** The first occurrence on or after `today` (used when a paused item is resumed). */
export function firstOnOrAfter(item, today) {
  let date = item.nextDueDate;
  for (let i = 0; date < today && i < 100000; i += 1) date = nextOccurrence(date, item.frequency, item.startDate);
  return date;
}

/** Active items' occurrences after today and within `days` days, soonest first. */
export function upcoming(items, today, days = UPCOMING_DAYS) {
  const end = addDays(today, days);
  const list = [];
  for (const item of items) {
    if (!item.active) continue;
    let date = item.nextDueDate;
    for (let i = 0; date <= end && i < MAX_CATCH_UP; i += 1) {
      if (date > today) list.push({ item, date });
      date = nextOccurrence(date, item.frequency, item.startDate);
    }
  }
  return list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.item.name.localeCompare(b.item.name)));
}

/** The id of the transaction an item creates on a date: the same every time. */
export function recurringTransactionId(itemId, date) {
  return `rec-${itemId}-${date}`;
}

/** The transaction an item creates on a date. */
export function recurringTransaction(item, date) {
  return {
    id: recurringTransactionId(item.id, date),
    date,
    amountCents: item.amountCents,
    categoryId: item.categoryId,
    note: item.name,
    recurringId: item.id,
    cardAccountId: item.cardAccountId ?? null,
  };
}

/**
 * The database changes for catching up all items: each due item's transactions (added
 * only if missing) and its new next due date, to be saved together.
 */
export function catchUpOps(items, today) {
  const ops = [];
  let created = 0;
  for (const item of items) {
    const { dates, nextDueDate } = dueDates(item, today);
    if (!dates.length) continue;
    for (const date of dates) ops.push({ store: STORES.transactions, add: recurringTransaction(item, date) });
    ops.push({ store: STORES.recurring, put: { ...item, nextDueDate } });
    created += dates.length;
  }
  return { ops, created };
}

/**
 * Checks a recurring item before saving. Returns null or { field, message }.
 * categoryIds: Set of existing category ids.
 */
export function validateRecurring({ name, amountCents, categoryId, frequency, nextDueDate }, categoryIds) {
  const fail = (field, message) => ({ field, message });
  const trimmed = (name ?? '').trim();
  if (!trimmed) return fail('name', 'Enter a name, for example Rent.');
  if (trimmed.length > RECURRING_NAME_MAX) return fail('name', `Keep the name under ${RECURRING_NAME_MAX} characters.`);
  if (amountCents == null) return fail('amount', 'Enter an amount, for example 12.50.');
  if (!isCents(amountCents) || amountCents <= 0) return fail('amount', 'The amount must be more than zero.');
  if (!categoryIds.has(categoryId)) return fail('category', 'Choose a category.');
  if (!FREQUENCIES.includes(frequency)) return fail('frequency', 'Choose how often it repeats.');
  if (!isISODate(nextDueDate)) return fail('date', 'Choose the next date it’s due.');
  return null;
}

// ---------- Storage ----------

export function loadRecurring() {
  return getAll(STORES.recurring);
}

/** Creates every due transaction and moves due dates forward, in one step. Returns the count. */
export async function runCatchUp(today = toISODate()) {
  const { ops, created } = catchUpOps(await loadRecurring(), today);
  if (ops.length) await writeMany(ops);
  return created;
}

/** Saves a new or changed item (name trimmed). Returns the saved record. */
export function saveRecurring(item) {
  return put(STORES.recurring, { ...item, name: item.name.trim() });
}

/** Deletes an item. Its past transactions stay, as ordinary transactions. */
export async function deleteRecurring(id) {
  const transactions = await getAllByIndex(STORES.transactions, 'recurringId', id);
  await writeMany([
    ...transactions.map((t) => ({ store: STORES.transactions, put: { ...t, recurringId: null } })),
    { store: STORES.recurring, delete: id },
  ]);
}
