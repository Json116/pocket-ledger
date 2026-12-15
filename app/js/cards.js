// Credit cards: expenses can say which card paid for them ("Paid with"), and a card
// payment (a transaction in the "Card payment" category, kind 'transfer') pays a card
// off without counting as spending. A card's balance is its latest statement balance
// plus the purchases made with it after that statement, minus the payments after it.
// It is worked out each time, never stored, so editing or deleting a transaction just
// changes it, and the next statement corrects anything Budget doesn't see (interest, fees).
import { getAllByIndex } from './db.js';
import { STORES } from './schema.js';
import { sumCents } from './money.js';

export { CARD_PAYMENT_NAME, cardPaymentCategory } from './starter-categories.js';

export function isCard(account) {
  return account?.type === 'credit card';
}

/** Cards that can be chosen: not archived, plus `keepId` (the one already chosen). */
export function cardChoices(accounts, keepId = null) {
  return accounts.filter((a) => isCard(a) && (!a.archived || a.id === keepId));
}

/**
 * The card used for the most recent expense (by date, then when entered) that said
 * how it was paid, or null for "Not a card". New expenses start with it.
 */
export function lastCardUsed(transactions, categoriesById, cardIds) {
  let best = null;
  for (const t of transactions) {
    if (categoriesById.get(t.categoryId)?.kind !== 'expense') continue;
    const key = `${t.date}|${t.createdAt ?? ''}`;
    if (!best || key > best.key) best = { key, cardAccountId: t.cardAccountId ?? null };
  }
  const id = best?.cardAccountId ?? null;
  return id && cardIds.has(id) ? id : null;
}

/**
 * A card's balance as of `today`.
 *   statements    the card's balance entries
 *   transactions  transactions with cardAccountId = this card
 * Purchases (expense categories) add, card payments (transfer) subtract; only those
 * after the latest statement's date and not in the future count. With no statement,
 * the balance starts from zero.
 * Returns { balanceCents, statement (latest entry or null), purchasesCents,
 *   paymentsCents, activity (the transactions counted, newest first) }.
 */
export function cardBalance(statements, transactions, categoriesById, today) {
  const statement = [...statements].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))).at(-1) ?? null;
  const activity = transactions
    .filter((t) => t.date <= today && (!statement || t.date > statement.date))
    .filter((t) => ['expense', 'transfer'].includes(categoriesById.get(t.categoryId)?.kind))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.createdAt ?? '').localeCompare(a.createdAt ?? '')));
  const purchasesCents = sumCents(activity.filter((t) => categoriesById.get(t.categoryId).kind === 'expense').map((t) => t.amountCents));
  const paymentsCents = sumCents(activity.filter((t) => categoriesById.get(t.categoryId).kind === 'transfer').map((t) => t.amountCents));
  return {
    balanceCents: sumCents([statement?.balanceCents ?? 0, purchasesCents, -paymentsCents]),
    statement,
    purchasesCents,
    paymentsCents,
    activity,
  };
}

/**
 * Checks the card of a transaction or recurring item (kind: its category's kind).
 * Card payments need a card; expenses may have one; other kinds have none.
 * Returns null or a message.
 */
export function validateCard(cardAccountId, kind, cardIds) {
  if (kind === 'transfer') {
    if (!cardAccountId || !cardIds.has(cardAccountId)) return 'Choose the card you paid.';
    return null;
  }
  if (cardAccountId == null) return null;
  if (kind !== 'expense') return 'Only expenses can be paid with a card.';
  if (!cardIds.has(cardAccountId)) return 'Choose a card, or Not a card.';
  return null;
}

/** Transactions paid with, or paying, one card. */
export function loadCardTransactions(accountId) {
  return getAllByIndex(STORES.transactions, 'cardAccountId', accountId);
}

/** Every transaction that has a card. */
export function loadAllCardTransactions() {
  return getAllByIndex(STORES.transactions, 'cardAccountId');
}
