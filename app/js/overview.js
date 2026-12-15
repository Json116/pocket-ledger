// Overview maths (pure): net worth change since last month, the largest accounts,
// home equity and the one banner to show.
import { rangeStart } from './snapshots.js';
import { formatMoney, sumCents } from './money.js';

export const TOP_ACCOUNTS = 4;
export const BUDGET_BANNER_PERCENT = 90; // "the month's budget is over 90% used"

const whole = { cents: false };

/**
 * Net worth change "since last month": against the latest snapshot on or before the
 * same day last month; while the history is shorter, against the earliest snapshot
 * before today. Returns { changeCents, sinceDate } or null (no earlier day yet).
 */
export function changeSince(snapshots, netWorthCents, today) {
  const monthAgo = rangeStart('1M', today);
  const earlier = snapshots
    .filter((s) => s.date < today && Number.isSafeInteger(s.netWorthCents))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!earlier.length) return null;
  const base = earlier.filter((s) => s.date <= monthAgo).at(-1) ?? earlier[0];
  return { changeCents: netWorthCents - base.netWorthCents, sinceDate: base.date };
}

/**
 * The largest active accounts by balance (debts by the amount owed), at most `n`.
 * Holdings in no account count as one "Investments" entry
 * ({ investments: true, balanceCents, holdings }), so a portfolio outside the
 * accounts still shows. looseRows: portfolio rows of holdings in no active account.
 */
export function topAccounts(summaries, looseRows = [], n = TOP_ACCOUNTS) {
  const entries = summaries.filter((s) => !s.account.archived && s.balanceCents != null);
  if (looseRows.some((r) => r.position.sharesMicro > 0)) {
    entries.push({ investments: true, balanceCents: sumCents(looseRows.map((r) => r.valueCents)), holdings: looseRows });
  }
  return entries.sort((a, b) => Math.abs(b.balanceCents) - Math.abs(a.balanceCents)).slice(0, n);
}

/** A property's equity: its value minus the balances of mortgages linked to it (null if none is). */
export function homeEquity(propertySummary, summaries) {
  const loans = summaries.filter((s) => !s.account.archived && s.mortgage?.details.propertyAccountId === propertySummary.account.id);
  if (!loans.length) return null;
  return propertySummary.balanceCents - sumCents(loans.map((s) => s.balanceCents ?? 0));
}

/** Active accounts whose balance hasn't been updated in over 30 days. */
export function staleCount(summaries) {
  return summaries.filter((s) => !s.account.archived && s.staleDays).length;
}

/**
 * The one banner to show, in priority order: backup due, this month's budget over
 * 90% used, stale balances. Returns { kind: 'backup' | 'budget' | 'stale', text } or null.
 *   backupText  reminderText(...) or null
 *   budget      budgetGrid(...).status for this month; monthName e.g. "December"
 *   stale       staleCount(...)
 */
export function pickBanner({ backupText = null, budget = null, monthName = '', stale = 0 }) {
  if (backupText) return { kind: 'backup', text: backupText };
  if (budget?.percentUsed != null && budget.percentUsed > BUDGET_BANNER_PERCENT) {
    const text = budget.state === 'over'
      ? `${monthName} budget is ${budget.percentUsed}% used, ${formatMoney(-budget.leftCents, whole)} over.`
      : `${monthName} budget is ${budget.percentUsed}% used, ${formatMoney(budget.leftCents, whole)} left.`;
    return { kind: 'budget', text };
  }
  if (stale > 0) {
    return { kind: 'stale', text: `${stale === 1 ? '1 balance hasn’t' : `${stale} balances haven’t`} been updated in over 30 days.` };
  }
  return null;
}
