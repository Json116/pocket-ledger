// Numbers behind the charts (pure, integer cents): income and spending per month for
// the Budget trend chart, and "nice" money axes.
import { sumCents } from './money.js';
import { monthKey, addMonths } from './dates.js';

/** The `count` month keys ending with `lastKey`, oldest first. */
export function monthsEnding(lastKey, count = 12) {
  return Array.from({ length: count }, (_, i) => addMonths(lastKey, i - count + 1));
}

/**
 * Income and spending per month. categoriesById: Map id -> category (unknown
 * categories count as spending, as in the month summary; saving is neither).
 * Returns [{ month, incomeCents, spentCents }] in the order of `months`.
 */
export function monthlyTotals(transactions, categoriesById, months) {
  const totals = new Map(months.map((m) => [m, { income: [], spent: [] }]));
  for (const t of transactions) {
    const bucket = totals.get(monthKey(t.date));
    if (!bucket) continue;
    const kind = categoriesById.get(t.categoryId)?.kind ?? 'expense';
    if (kind === 'income') bucket.income.push(t.amountCents);
    else if (kind === 'expense') bucket.spent.push(t.amountCents);
  }
  return months.map((month) => ({
    month,
    incomeCents: sumCents(totals.get(month).income),
    spentCents: sumCents(totals.get(month).spent),
  }));
}

/**
 * A money axis from 0 that fits `maxCents`, with 2-4 round steps (1, 2, 2.5 or 5 times
 * a power of ten dollars). Returns { maxCents, ticks: [0, ..., maxCents] }.
 */
export function niceScale(maxCents) {
  if (!(maxCents > 0)) return { maxCents: 10000, ticks: [0, 5000, 10000] };
  const dollars = maxCents / 100;
  const magnitude = Math.max(1, 10 ** Math.floor(Math.log10(dollars / 3))); // steps of at least $1
  let step = magnitude;
  for (const m of [1, 2, 2.5, 5, 10]) {
    step = m * magnitude;
    if (dollars / step <= 4) break;
  }
  const count = Math.max(1, Math.ceil(dollars / step - 1e-9));
  const stepCents = Math.round(step * 100);
  const ticks = Array.from({ length: count + 1 }, (_, i) => i * stepCents);
  return { maxCents: ticks.at(-1), ticks };
}


/**
 * A money axis fitted to the values (line charts need not start at zero): round
 * bounds from a 1/2/2.5/5 step, never below zero when all values are >= 0.
 * Returns { minCents, maxCents }.
 */
export function niceRange(minCents, maxCents) {
  let lo = Math.min(minCents, maxCents);
  let hi = Math.max(minCents, maxCents);
  if (lo === hi) {
    const pad = Math.max(10000, Math.abs(hi) / 10); // $100 or 10%
    lo -= pad;
    hi += pad;
  }
  const span = (hi - lo) / 100;
  const magnitude = Math.max(0.01, 10 ** Math.floor(Math.log10(span / 2)));
  let step = magnitude;
  for (const m of [1, 2, 2.5, 5, 10]) {
    step = m * magnitude;
    if (span / step <= 4) break;
  }
  const stepCents = Math.max(1, Math.round(step * 100));
  let minOut = Math.floor(lo / stepCents) * stepCents;
  const maxOut = Math.ceil(hi / stepCents) * stepCents;
  if (Math.min(minCents, maxCents) >= 0 && minOut < 0) minOut = 0;
  return { minCents: minOut, maxCents: maxOut };
}
