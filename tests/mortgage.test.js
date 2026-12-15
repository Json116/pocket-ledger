// Mortgage maths (build step 11). All figures are made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  monthlyPayment, monthlyInterest, paymentDate, buildSchedule, balanceOn, mortgageSummary,
  extraPaymentEffect, parseRate, validateMortgage, validateExtraPayment,
} from '../app/js/mortgage.js';
import { validateBackup, buildBackup } from '../app/js/backup.js';
import { buildDemoData } from '../app/js/demo-data.js';

const LOAN = { principalCents: 30000000, ratePercent: 6.5, termMonths: 360, firstPaymentDate: '2025-02-01', paymentCents: 189620, extraPayments: [] };

test('spec example: $300,000 at 6.5% for 360 months is $1,896.20 a month', () => {
  assert.equal(monthlyPayment(30000000, 6.5, 360), 189620);
  assert.equal(monthlyPayment(1200000, 0, 12), 100000, '0%: principal / term');
  assert.equal(monthlyPayment(1000000, 0, 3), 333334, '0%: rounded up so it pays off in the term');
});

test('monthly interest: exact integer maths, rounded half up', () => {
  assert.equal(monthlyInterest(30000000, 6.5), 162500);
  assert.equal(monthlyInterest(100001, 6), 500);   // 500.005
  assert.equal(monthlyInterest(100100, 6), 501);   // 500.5
  assert.equal(monthlyInterest(10000000, 6.125), 51042); // 51041.67
  assert.equal(monthlyInterest(0, 6.5), 0);
});

test('payment dates keep the first payment’s day, clamped to short months', () => {
  assert.equal(paymentDate('2025-01-31', 0), '2025-01-31');
  assert.equal(paymentDate('2025-01-31', 1), '2025-02-28');
  assert.equal(paymentDate('2025-01-31', 2), '2025-03-31');
  assert.equal(paymentDate('2025-11-15', 3), '2026-02-15');
});

test('full schedule: 360 payments, final balance exactly zero, never negative', () => {
  const { rows, paidOff } = buildSchedule(LOAN);
  assert.equal(paidOff, true);
  assert.equal(rows.length, 360);
  assert.deepEqual([rows[0].principalCents, rows[0].interestCents, rows[0].balanceCents], [27120, 162500, 29972880]);
  assert.equal(rows.at(-1).balanceCents, 0);
  assert.equal(rows.at(-1).date, '2055-01-01');
  assert.ok(rows.every((r) => r.balanceCents >= 0 && r.principalCents > 0 && r.principalCents + r.interestCents === r.paymentCents));
  assert.equal(rows.reduce((sum, r) => sum + r.principalCents, 0), LOAN.principalCents);
  assert.ok(rows.at(-1).paymentCents - LOAN.paymentCents < 1000, 'last payment takes only the rounding remainder');
});

test('final payment of a short loan brings the balance to exactly zero', () => {
  for (const [principalCents, ratePercent, termMonths] of [[100000, 5, 12], [123457, 7.25, 7], [5000000, 0, 36], [99999, 29.999, 24]]) {
    const loan = { principalCents, ratePercent, termMonths, firstPaymentDate: '2026-01-10', paymentCents: monthlyPayment(principalCents, ratePercent, termMonths) };
    const { rows, paidOff } = buildSchedule(loan);
    assert.equal(paidOff, true);
    assert.equal(rows.length, termMonths, `${principalCents} at ${ratePercent}%`);
    assert.equal(rows.at(-1).balanceCents, 0);
    assert.ok(rows.every((r) => r.balanceCents >= 0));
    assert.equal(rows.reduce((sum, r) => sum + r.principalCents + r.extraCents, 0), principalCents);
  }
});

test('extra principal payments are applied on their dates', () => {
  const loan = { ...LOAN, extraPayments: [{ date: '2026-06-15', amountCents: 1000000 }, { date: '2026-08-01', amountCents: 50000 }] };
  const base = buildSchedule(LOAN);
  const withExtra = buildSchedule(loan);
  const before = balanceOn(withExtra, loan.principalCents, '2026-06-14');
  assert.equal(before, balanceOn(base, LOAN.principalCents, '2026-06-14'), 'nothing changes before the extra');
  assert.equal(balanceOn(withExtra, loan.principalCents, '2026-06-15'), before - 1000000);
  // An extra on a payment date comes after that payment, and is shown on its row.
  const aug = withExtra.rows.find((r) => r.date === '2026-08-01');
  assert.equal(aug.extraCents, 50000);
  assert.ok(withExtra.rows.length < base.rows.length);
  assert.equal(withExtra.rows.at(-1).balanceCents, 0);
  assert.equal(withExtra.rows.reduce((s, r) => s + r.principalCents + r.extraCents, 0), LOAN.principalCents);
});

test('a statement balance resets the schedule from that date on', () => {
  const statements = [{ date: '2026-06-10', balanceCents: 29000000 }];
  const schedule = buildSchedule(LOAN, statements);
  assert.equal(balanceOn(schedule, LOAN.principalCents, '2026-06-10'), 29000000);
  const july = schedule.rows.find((r) => r.date === '2026-07-01');
  assert.equal(july.interestCents, monthlyInterest(29000000, 6.5));
  assert.equal(july.balanceCents, 29000000 - (189620 - july.interestCents));
  // A statement on a payment date is the balance after that payment.
  const onPayment = buildSchedule(LOAN, [{ date: '2026-06-01', balanceCents: 29100000 }]);
  assert.equal(onPayment.rows.find((r) => r.date === '2026-06-01').balanceCents, 29100000);
  assert.equal(onPayment.rows.find((r) => r.date === '2026-06-01').statementCents, 29100000);
  // A statement of zero means paid off.
  const zero = buildSchedule(LOAN, [{ date: '2026-03-05', balanceCents: 0 }]);
  assert.equal(zero.paidOff, true);
  assert.equal(zero.rows.at(-1).date, '2026-03-01');
  // A statement before the first payment replaces the starting balance.
  const early = buildSchedule(LOAN, [{ date: '2025-01-15', balanceCents: 20000000 }]);
  assert.equal(early.rows[0].interestCents, monthlyInterest(20000000, 6.5));
});

test('summary as of a date', () => {
  const summary = mortgageSummary(LOAN, [], '2026-12-15');
  const { rows } = summary.schedule;
  const past = rows.filter((r) => r.date <= '2026-12-15');
  assert.equal(past.length, 23);
  assert.equal(summary.balanceCents, past.at(-1).balanceCents);
  assert.equal(summary.principalPaidCents, LOAN.principalCents - summary.balanceCents);
  assert.equal(summary.interestPaidCents, past.reduce((s, r) => s + r.interestCents, 0));
  assert.equal(summary.interestPaidCents + summary.interestRemainingCents, rows.reduce((s, r) => s + r.interestCents, 0));
  assert.equal(summary.nextPayment.date, '2027-01-01');
  assert.equal(summary.payoffDate, '2055-01-01');
  assert.equal(summary.paymentsLeft, 337);
  assert.ok(summary.paidOffPercent > 2 && summary.paidOffPercent < 3);
  // Before the first payment nothing is paid yet.
  const early = mortgageSummary(LOAN, [], '2025-01-20');
  assert.deepEqual([early.balanceCents, early.interestPaidCents, early.paidOffPercent], [30000000, 0, 0]);
});

test('a payment that doesn’t cover the interest never pays off', () => {
  const { paidOff, rows } = buildSchedule({ ...LOAN, paymentCents: 150000 });
  assert.equal(paidOff, false);
  assert.equal(rows.length, 0);
  assert.equal(mortgageSummary({ ...LOAN, paymentCents: 150000 }, [], '2026-12-15').payoffDate, null);
  // A statement that raises the balance past what the payment covers stops the schedule too.
  assert.equal(buildSchedule(LOAN, [{ date: '2026-06-10', balanceCents: 99000000 }]).paidOff, false);
});

test('extra payment calculator (what-if only)', () => {
  const monthly = extraPaymentEffect(LOAN, [], '2026-12-15', { monthlyCents: 20000 });
  assert.ok(monthly.monthsSaved > 0 && monthly.interestSavedCents > 0);
  assert.ok(monthly.payoffDate < '2055-01-01');
  const once = extraPaymentEffect(LOAN, [], '2026-12-15', { oneOffCents: 1000000 });
  assert.ok(once.monthsSaved > 0 && once.interestSavedCents > 0);
  assert.ok(once.monthsSaved < monthly.monthsSaved);
  assert.equal(extraPaymentEffect(LOAN, [], '2026-12-15', {}), null);
  assert.deepEqual(LOAN.extraPayments, [], 'the loan itself is not changed');
  // Paying it all off at once: the next payment is the last.
  const all = extraPaymentEffect(LOAN, [], '2026-12-15', { oneOffCents: 40000000 });
  assert.equal(all.payoffDate, '2027-01-01');
});

test('rate parsing and validation', () => {
  assert.equal(parseRate('6.5'), 6.5);
  assert.equal(parseRate('6.125 %'), 6.125);
  assert.equal(parseRate(''), null);
  assert.ok(Number.isNaN(parseRate('6.1234')));
  assert.ok(Number.isNaN(parseRate('six')));
  const ok = { principalCents: 30000000, ratePercent: 6.5, termMonths: 360, firstPaymentDate: '2025-02-01', paymentCents: 189620, escrowCents: null };
  assert.equal(validateMortgage(ok), null);
  assert.equal(validateMortgage({ ...ok, principalCents: 0 }).field, 'principal');
  assert.equal(validateMortgage({ ...ok, ratePercent: 31 }).field, 'rate');
  assert.equal(validateMortgage({ ...ok, ratePercent: NaN }).field, 'rate');
  assert.equal(validateMortgage({ ...ok, termMonths: 0 }).field, 'term');
  assert.equal(validateMortgage({ ...ok, termMonths: 12.5 }).field, 'term');
  assert.equal(validateMortgage({ ...ok, firstPaymentDate: '' }).field, 'date');
  assert.equal(validateMortgage({ ...ok, paymentCents: 162500 }).field, 'payment', 'interest only never pays off');
  assert.equal(validateMortgage({ ...ok, escrowCents: -1 }).field, 'escrow');
  assert.equal(validateExtraPayment({ date: '2026-01-01', amountCents: 500 }), null);
  assert.equal(validateExtraPayment({ date: '2026-01-01', amountCents: 0 }).field, 'amount');
});

test('backups check mortgage details; the demo mortgage is valid', () => {
  const demo = buildDemoData(new Date(2026, 11, 15));
  const backup = () => JSON.parse(JSON.stringify(buildBackup(demo, {}, { schemaVersion: 3, now: new Date(2026, 11, 15) })));
  assert.equal(validateBackup(backup(), { schemaVersion: 3 }).ok, true);
  const bad = backup();
  bad.data.mortgages[0].ratePercent = 99;
  bad.data.mortgages[0].propertyAccountId = 'gone';
  bad.data.mortgages[0].extraPayments.push({ date: 'soon', amountCents: 5 });
  const { errors } = validateBackup(bad, { schemaVersion: 3 });
  assert.ok(errors.some((e) => e.includes('invalid loan details')));
  assert.ok(errors.some((e) => e.includes('home that isn’t in the backup')));
  assert.ok(errors.some((e) => e.includes('invalid extra payment')));
});
