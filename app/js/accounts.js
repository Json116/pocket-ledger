// Accounts and their balance history. A balance is updated by hand from a statement;
// the current balance is the latest entry. Liabilities (mortgage, loans, cards) are
// entered as the positive amount owed and shown with a minus sign.
import { getAll, getAllByIndex, writeMany } from './db.js';
import { STORES } from './schema.js';
import { isCents, sumCents } from './money.js';
import { isISODate, daysBetween } from './dates.js';
import { newId } from './records.js';
import { mortgageSummary } from './mortgage.js';
import { cardBalance, isCard } from './cards.js';

// type -> label, group, icon and tile colour ('debt' = negative tile, as in the spec)
export const ACCOUNT_TYPES = {
  checking: { label: 'Checking', group: 'asset', icon: 'wallet', color: 'teal' },
  savings: { label: 'Savings', group: 'asset', icon: 'piggy-bank', color: 'green' },
  retirement: { label: 'Retirement', group: 'asset', icon: 'trending-up', color: 'indigo' },
  property: { label: 'Property', group: 'asset', icon: 'house', color: 'blue' },
  vehicle: { label: 'Vehicle', group: 'asset', icon: 'car', color: 'purple' },
  'other asset': { label: 'Other asset', group: 'asset', icon: 'ellipsis', color: 'amber' },
  mortgage: { label: 'Mortgage', group: 'liability', icon: 'house', color: 'debt' },
  loan: { label: 'Loan', group: 'liability', icon: 'landmark', color: 'debt' },
  'credit card': { label: 'Credit card', group: 'liability', icon: 'credit-card', color: 'debt' },
  'other debt': { label: 'Other debt', group: 'liability', icon: 'ellipsis', color: 'debt' },
};

export const ACCOUNT_NAME_MAX = 40;
export const STALE_DAYS = 30;
export const APY_MAX = 25;

export function isLiability(account) {
  return ACCOUNT_TYPES[account.type]?.group === 'liability';
}

/** Accounts in display order: sortOrder, then name. */
export function sortAccounts(accounts) {
  return [...accounts].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name));
}

/** An account's entries, oldest first (by date, then when entered). */
export function sortBalances(entries) {
  return [...entries].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.createdAt ?? '').localeCompare(b.createdAt ?? '')));
}

/** The latest entry (by date), or null. */
export function latestBalance(entries) {
  return entries.length ? sortBalances(entries).at(-1) : null;
}

/** Days since the latest update if more than 30, else null ("Not updated in 45 days"). */
export function staleDays(latestDate, today) {
  if (!latestDate) return null;
  const days = daysBetween(latestDate, today);
  return days > STALE_DAYS ? days : null;
}

/**
 * Each account with its current balance. A mortgage with its loan details takes its
 * balance from the schedule (never stale). A credit card's balance is its latest
 * statement plus purchases and minus payments since (cards.js); its date and staleness
 * are the statement's. Returns [{ account, balanceCents, date, staleDays,
 * mortgage: { details, summary } or null, card: cardBalance result or null }] in
 * display order (balanceCents and date are null with no entries).
 *   cards  { transactions (those with a cardAccountId), categoriesById }
 *   holdingValues  Map accountId -> { valueCents, count } (investments.js valueByAccount):
 *                  an account with holdings takes its balance from them (never stale)
 */
export function accountSummaries(accounts, balances, today, mortgages = [], cards = null, holdingValues = new Map()) {
  const byAccount = new Map();
  for (const b of balances) {
    if (!byAccount.has(b.accountId)) byAccount.set(b.accountId, []);
    byAccount.get(b.accountId).push(b);
  }
  const detailsByAccount = new Map(mortgages.map((m) => [m.accountId, m]));
  return sortAccounts(accounts).map((account) => {
    const entries = byAccount.get(account.id) ?? [];
    const fromHoldings = holdingValues.get(account.id);
    if (fromHoldings?.count) {
      return { account, balanceCents: fromHoldings.valueCents, date: today, staleDays: null, mortgage: null, card: null, holdings: fromHoldings };
    }
    const details = account.type === 'mortgage' ? detailsByAccount.get(account.id) : null;
    if (details) {
      const summary = mortgageSummary(details, entries, today);
      return { account, balanceCents: summary.balanceCents, date: today, staleDays: null, mortgage: { details, summary }, card: null };
    }
    if (isCard(account) && cards) {
      const card = cardBalance(entries, cards.transactions.filter((t) => t.cardAccountId === account.id), cards.categoriesById, today);
      const hasAny = card.statement || card.activity.length;
      return {
        account,
        balanceCents: hasAny ? card.balanceCents : null,
        date: card.statement?.date ?? null,
        staleDays: staleDays(card.statement?.date, today),
        mortgage: null,
        card,
      };
    }
    const latest = latestBalance(entries);
    return {
      account,
      balanceCents: latest?.balanceCents ?? null,
      date: latest?.date ?? null,
      staleDays: staleDays(latest?.date, today),
      mortgage: null,
      card: null,
    };
  });
}

/** Totals of active accounts: { assetsCents, liabilitiesCents } (liabilities as owed, positive). */
export function groupTotals(summaries) {
  const active = summaries.filter((s) => !s.account.archived);
  return {
    assetsCents: sumCents(active.filter((s) => !isLiability(s.account)).map((s) => s.balanceCents ?? 0)),
    liabilitiesCents: sumCents(active.filter((s) => isLiability(s.account)).map((s) => s.balanceCents ?? 0)),
  };
}

/**
 * Interest a balance earns in a year at an APY (the yearly rate with compounding
 * already included), rounded to the cent. Integer maths on basis points: 4.1% = 410.
 */
export function apyInterest(balanceCents, apyPercent) {
  if (!(balanceCents > 0) || !(apyPercent > 0)) return 0;
  const basisPoints = Math.round(apyPercent * 100);
  return Math.round((balanceCents * basisPoints) / 10000);
}

/** Parses an APY typed by the user ("4.1", "4.10%"). Returns a number, null if empty, or NaN. */
export function parseApy(text) {
  const s = String(text ?? '').replace(/[\s%]/g, '');
  if (s === '') return null;
  if (!/^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(s)) return NaN;
  return Number(s);
}

/** Checks an account before saving. Returns null or { field, message }. */
export function validateAccount({ name, type, apyPercent }, others) {
  const fail = (field, message) => ({ field, message });
  const trimmed = (name ?? '').trim();
  if (!trimmed) return fail('name', 'Enter a name, for example Savings.');
  if (trimmed.length > ACCOUNT_NAME_MAX) return fail('name', `Keep the name under ${ACCOUNT_NAME_MAX} characters.`);
  if (others.some((a) => a.name.trim().toLowerCase() === trimmed.toLowerCase())) return fail('name', `There is already an account called “${trimmed}”.`);
  if (!ACCOUNT_TYPES[type]) return fail('type', 'Choose a type.');
  if (apyPercent != null) {
    if (type !== 'savings') return fail('apy', 'Only savings accounts have an APY.');
    if (!(Number.isFinite(apyPercent) && apyPercent > 0 && apyPercent <= APY_MAX)) return fail('apy', `Enter the APY as a percentage, for example 4.1 (up to ${APY_MAX}).`);
  }
  return null;
}

/** Checks a balance entry. Returns null or { field, message }. */
export function validateBalance({ balanceCents, date }, today) {
  if (balanceCents == null || !isCents(balanceCents)) return { field: 'amount', message: 'Enter the balance, for example 1250.00.' };
  if (!isISODate(date)) return { field: 'date', message: 'Choose a date.' };
  if (date > today) return { field: 'date', message: 'The date can’t be in the future.' };
  return null;
}

/** A balance as it counts toward net worth: liabilities are negative. */
export function signedBalance(account, cents) {
  return isLiability(account) && cents ? -cents : cents;
}

/**
 * History with the change from the entry before, newest first:
 * [{ entry, changeCents (as it counts toward net worth) or null for the first }].
 */
export function balanceHistory(account, entries) {
  const sorted = sortBalances(entries);
  return sorted.map((entry, i) => ({
    entry,
    changeCents: i ? signedBalance(account, entry.balanceCents) - signedBalance(account, sorted[i - 1].balanceCents) : null,
  })).reverse();
}

/** "At 4.1% APY, $12,000 becomes about $12,492 in a year." or null. */
export function apyProjection(balanceCents, apyPercent, format) {
  if (!(apyPercent > 0) || !(balanceCents > 0)) return null;
  const after = balanceCents + apyInterest(balanceCents, apyPercent);
  return `At ${apyPercent}% APY, ${format(balanceCents)} becomes about ${format(after)} in a year.`;
}

/** Chart positions for a history (oldest first): x from 0 to 1 by date. */
export function historyPoints(entries) {
  const sorted = sortBalances(entries);
  const first = sorted[0]?.date;
  const span = sorted.length > 1 ? daysBetween(first, sorted.at(-1).date) : 0;
  return sorted.map((entry, i) => ({
    entry,
    x: span > 0 ? daysBetween(first, entry.date) / span : (sorted.length > 1 ? i / (sorted.length - 1) : 0),
  }));
}

// ---------- Storage ----------

export function loadAccounts() {
  return getAll(STORES.accounts);
}

export function loadBalances() {
  return getAll(STORES.balances);
}

export function loadAccountBalances(accountId) {
  return getAllByIndex(STORES.balances, 'accountId', accountId);
}

/** Ops that save a balance entry, replacing any other entry of that account on the same date. */
function balanceOps(entry, existing) {
  const sameDay = existing.filter((b) => b.date === entry.date && b.id !== entry.id);
  return [
    ...sameDay.map((b) => ({ store: STORES.balances, delete: b.id })),
    { store: STORES.balances, put: entry },
  ];
}

/** Saves a new or changed account; a new one is saved together with its first balance. */
export async function saveAccount(account, firstBalance = null) {
  const record = { ...account, id: account.id ?? newId(), name: account.name.trim() };
  const [saved] = await writeMany([
    { store: STORES.accounts, put: record },
    ...(firstBalance ? [{ store: STORES.balances, put: { ...firstBalance, accountId: record.id } }] : []),
  ]);
  return saved;
}

/** Saves a balance entry (one per account per day: an entry on the same date is replaced). */
export async function saveBalance(entry) {
  const existing = await loadAccountBalances(entry.accountId);
  await writeMany(balanceOps(entry, existing));
}

export function deleteBalance(id) {
  return writeMany([{ store: STORES.balances, delete: id }]);
}

/**
 * Deletes an account with its balance history and mortgage details. Transactions and
 * recurring items paid with it (a card) are kept, without the card; holdings in it
 * are kept, in no account.
 */
export async function deleteAccount(id) {
  const [balances, mortgages, paidWith, recurring, holdings] = await Promise.all([
    loadAccountBalances(id),
    getAllByIndex(STORES.mortgages, 'accountId', id),
    getAllByIndex(STORES.transactions, 'cardAccountId', id),
    getAll(STORES.recurring),
    getAll(STORES.holdings),
  ]);
  await writeMany([
    ...balances.map((b) => ({ store: STORES.balances, delete: b.id })),
    ...mortgages.map((m) => ({ store: STORES.mortgages, delete: m.id })),
    ...paidWith.map((t) => ({ store: STORES.transactions, put: { ...t, cardAccountId: null } })),
    ...recurring.filter((r) => r.cardAccountId === id).map((r) => ({ store: STORES.recurring, put: { ...r, cardAccountId: null } })),
    ...holdings.filter((x) => x.accountId === id).map((x) => ({ store: STORES.holdings, put: { ...x, accountId: null } })),
    { store: STORES.accounts, delete: id },
  ]);
}
