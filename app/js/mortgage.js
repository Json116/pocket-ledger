// Mortgage maths (pure, integer cents) and storage.
//
// The schedule assumes each payment is made on its due date. Within a day the order
// is: the scheduled payment, then extra principal payments, then a statement balance
// (a statement is the balance after that day's payments). Interest for a payment is
// one month's interest on the balance just before it, rounded to the cent; the final
// payment is whatever brings the balance to exactly zero (the term's last payment also
// takes the few cents left over from rounding the monthly payment).
import { getAllByIndex, getAll, writeMany } from './db.js';
import { STORES } from './schema.js';
import { isCents, sumCents } from './money.js';
import { isISODate, monthKey, addMonths, dayInMonth, dayOfMonth } from './dates.js';

export const RATE_MAX = 30;          // percent a year
export const TERM_MAX = 600;         // months (50 years)
const SCHEDULE_LIMIT = 1200;         // payments; a schedule never runs longer

/** Percent a year as thousandths of a percent (6.125% -> 6125), so interest is integer maths. */
function rateMilli(ratePercent) {
  return Math.round(ratePercent * 1000);
}

/** One month's interest on a balance, rounded half up to the cent (exact integer maths). */
export function monthlyInterest(balanceCents, ratePercent) {
  if (balanceCents <= 0) return 0;
  const numerator = balanceCents * rateMilli(ratePercent);
  const denominator = 1200000; // 100 (percent) x 1000 (milli) x 12 (months)
  const whole = Math.floor(numerator / denominator);
  return numerator - whole * denominator >= denominator / 2 ? whole + 1 : whole;
}

/**
 * Monthly principal-and-interest payment (standard amortization formula), in cents.
 * $300,000 at 6.5% for 360 months -> 189620.
 */
export function monthlyPayment(principalCents, ratePercent, termMonths) {
  if (!(principalCents > 0) || !(termMonths > 0)) return 0;
  if (!(ratePercent > 0)) return Math.ceil(principalCents / termMonths);
  const r = ratePercent / 100 / 12;
  return Math.round((principalCents * r) / (1 - (1 + r) ** -termMonths));
}

/** Due date of payment number `index` (0 = the first), keeping the first payment's day. */
export function paymentDate(firstPaymentDate, index) {
  return dayInMonth(addMonths(monthKey(firstPaymentDate), index), dayOfMonth(firstPaymentDate));
}

/**
 * The full schedule.
 *   details     { principalCents, ratePercent, termMonths, firstPaymentDate, paymentCents,
 *                 extraPayments: [{ date, amountCents }] }
 *   statements  [{ date, balanceCents }] (balance entries of the mortgage account)
 *   whatIf      { extraMonthlyCents, extraFrom } adds extra to every payment dated after
 *               extraFrom; { oneOff: { date, amountCents } } adds one extra payment
 * Returns {
 *   rows: [{ index, date, paymentCents, principalCents, interestCents,
 *            extraCents (extra principal since the last payment, up to and including this day),
 *            statementCents (a statement balance in that time, or null),
 *            balanceCents (after everything that day) }],
 *   events: [{ date, balanceCents }] (balance after each change, in order),
 *   paidOff (false if the payment never covers the interest)
 * }
 */
export function buildSchedule(details, statements = [], whatIf = {}) {
  const { principalCents, ratePercent, firstPaymentDate, paymentCents } = details;
  const extras = [...(details.extraPayments ?? [])];
  if (whatIf.oneOff?.amountCents > 0) extras.push(whatIf.oneOff);
  extras.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const stmts = [...statements].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.createdAt ?? '').localeCompare(b.createdAt ?? '')));

  let balance = principalCents;
  const events = [];
  let e = 0;
  let s = 0;
  // Applies extras and statements dated up to `date`; returns what it applied.
  const applyBefore = (date, inclusive) => {
    let extra = 0;
    let statement = null;
    // Events up to `date` (inclusive or not), extras before statements on the same day.
    while (true) {
      const nextExtra = extras[e];
      const nextStmt = stmts[s];
      const extraDue = nextExtra && (inclusive ? nextExtra.date <= date : nextExtra.date < date);
      const stmtDue = nextStmt && (inclusive ? nextStmt.date <= date : nextStmt.date < date);
      if (!extraDue && !stmtDue) break;
      if (extraDue && (!stmtDue || nextExtra.date <= nextStmt.date)) {
        const amount = Math.min(nextExtra.amountCents, balance);
        balance -= amount;
        extra += amount;
        events.push({ date: nextExtra.date, balanceCents: balance });
        e += 1;
      } else {
        balance = Math.max(0, nextStmt.balanceCents);
        statement = balance;
        events.push({ date: nextStmt.date, balanceCents: balance });
        s += 1;
      }
    }
    return { extra, statement };
  };

  const rows = [];
  let paidOff = principalCents === 0;
  for (let index = 0; !paidOff && index < SCHEDULE_LIMIT; index += 1) {
    const date = paymentDate(firstPaymentDate, index);
    // Extras and statements dated before this payment (since the last one).
    const between = applyBefore(date, false);
    if (balance === 0) { paidOff = true; break; }
    const interest = monthlyInterest(balance, ratePercent);
    if (index === 0 && paymentCents <= interest) break; // never pays off
    let payment = paymentCents;
    let principal = payment - interest;
    // The last payment pays whatever is left: always when it is less than a payment,
    // and on the term's final payment when only a rounding remainder (< 1 payment) is left.
    const lastOfTerm = index === (details.termMonths ?? 0) - 1;
    if (principal >= balance || (lastOfTerm && balance - principal < paymentCents)) {
      principal = balance;
      payment = balance + interest;
    }
    if (principal <= 0) break; // never pays off (e.g. a statement raised the balance)
    balance -= principal;
    events.push({ date, balanceCents: balance });
    let extra = 0;
    if (whatIf.extraMonthlyCents > 0 && date > whatIf.extraFrom && balance > 0) {
      extra = Math.min(whatIf.extraMonthlyCents, balance);
      balance -= extra;
      events.push({ date, balanceCents: balance });
    }
    // Extras and statements on the payment date itself.
    const sameDay = applyBefore(date, true);
    rows.push({
      index, date, paymentCents: payment, principalCents: principal, interestCents: interest,
      extraCents: between.extra + extra + sameDay.extra,
      statementCents: sameDay.statement ?? between.statement,
      balanceCents: balance,
    });
    if (balance === 0) paidOff = true;
  }
  return { rows, events, paidOff };
}

/** Balance after everything dated on or before `date`. */
export function balanceOn(schedule, principalCents, date) {
  let balance = principalCents;
  for (const event of schedule.events) {
    if (event.date > date) break;
    balance = event.balanceCents;
  }
  return balance;
}

/**
 * Everything the mortgage screen shows, as of `today`.
 * Returns { balanceCents, paidOffPercent, principalPaidCents, interestPaidCents,
 *   interestRemainingCents, payoffDate, paymentsLeft, nextPayment (row or null), paidOff }.
 */
export function mortgageSummary(details, statements, today) {
  const schedule = buildSchedule(details, statements);
  const balanceCents = balanceOn(schedule, details.principalCents, today);
  const past = schedule.rows.filter((r) => r.date <= today);
  const future = schedule.rows.filter((r) => r.date > today);
  const principalPaidCents = Math.max(0, details.principalCents - balanceCents);
  return {
    schedule,
    balanceCents,
    paidOffPercent: details.principalCents > 0 ? Math.min(100, Math.max(0, (principalPaidCents * 100) / details.principalCents)) : 0,
    principalPaidCents,
    interestPaidCents: sumCents(past.map((r) => r.interestCents)),
    interestRemainingCents: sumCents(future.map((r) => r.interestCents)),
    payoffDate: schedule.paidOff ? (schedule.rows.at(-1)?.date ?? null) : null,
    paymentsLeft: future.length,
    nextPayment: future[0] ?? null,
    paidOff: schedule.paidOff,
  };
}

/**
 * What-if: an extra amount every month from the next payment on, or once on the
 * next payment date. Changes no data. Returns { payoffDate, monthsSaved,
 * interestSavedCents } or null when there is nothing to compare.
 */
export function extraPaymentEffect(details, statements, today, { monthlyCents = 0, oneOffCents = 0 }) {
  const base = mortgageSummary(details, statements, today);
  if (!base.paidOff || !base.nextPayment || !(monthlyCents > 0 || oneOffCents > 0)) return null;
  const whatIf = monthlyCents > 0
    ? { extraMonthlyCents: monthlyCents, extraFrom: today }
    : { oneOff: { date: base.nextPayment.date, amountCents: oneOffCents } };
  const schedule = buildSchedule(details, statements, whatIf);
  const future = schedule.rows.filter((r) => r.date > today);
  return {
    payoffDate: schedule.rows.at(-1)?.date ?? null,
    monthsSaved: base.paymentsLeft - future.length,
    interestSavedCents: base.interestRemainingCents - sumCents(future.map((r) => r.interestCents)),
  };
}

/** Parses an interest rate typed by the user ("6.5", "6.125%"): number, null if empty, or NaN. */
export function parseRate(text) {
  const s = String(text ?? '').replace(/[\s%]/g, '');
  if (s === '') return null;
  if (!/^(\d+(\.\d{0,3})?|\.\d{1,3})$/.test(s)) return NaN;
  return Number(s);
}

/** Checks mortgage details before saving. Returns null or { field, message }. */
export function validateMortgage({ principalCents, ratePercent, termMonths, firstPaymentDate, paymentCents, escrowCents }) {
  const fail = (field, message) => ({ field, message });
  if (!(isCents(principalCents) && principalCents > 0)) return fail('principal', 'Enter the original loan amount, for example 250000.');
  if (!(Number.isFinite(ratePercent) && ratePercent >= 0 && ratePercent <= RATE_MAX)) return fail('rate', `Enter the yearly interest rate, for example 6.5 (up to ${RATE_MAX}).`);
  if (!(Number.isInteger(termMonths) && termMonths > 0 && termMonths <= TERM_MAX)) return fail('term', `Enter the term in months, for example 360 for 30 years (up to ${TERM_MAX}).`);
  if (!isISODate(firstPaymentDate)) return fail('date', 'Choose the date of the first payment.');
  if (!(isCents(paymentCents) && paymentCents > 0)) return fail('payment', 'Enter the monthly payment (principal and interest).');
  if (paymentCents <= monthlyInterest(principalCents, ratePercent)) return fail('payment', 'That payment doesn’t cover the first month’s interest, so the loan would never be paid off.');
  if (escrowCents != null && !(isCents(escrowCents) && escrowCents >= 0)) return fail('escrow', 'Enter the monthly escrow, or leave it empty.');
  return null;
}

/** Checks an extra principal payment. Returns null or { field, message }. */
export function validateExtraPayment({ date, amountCents }) {
  if (!(isCents(amountCents) && amountCents > 0)) return { field: 'amount', message: 'Enter the amount, for example 500.' };
  if (!isISODate(date)) return { field: 'date', message: 'Choose a date.' };
  return null;
}

// ---------- Storage ----------

export async function loadMortgage(accountId) {
  const [found] = await getAllByIndex(STORES.mortgages, 'accountId', accountId);
  return found ?? null;
}

export function loadMortgages() {
  return getAll(STORES.mortgages);
}

export async function saveMortgage(details) {
  const [saved] = await writeMany([{ store: STORES.mortgages, put: details }]);
  return saved;
}

export function deleteMortgage(id) {
  return writeMany([{ store: STORES.mortgages, delete: id }]);
}
