// Mortgage parts of an account's screen (when its type is mortgage), the loan details
// and extra payment sheets, and the payment schedule screen (#/schedule/<accountId>).
import { h, setChildren } from '../ui/dom.js';
import {
  screenHeader, headerButton, sectionHeader, card, listGroup, listRow, chip, chipRow, footnote, emptyState,
  formError, fieldRow, amountInput, textInput, dateInput, selectInput, segmented, button, rowButton, stackedBar,
} from '../ui/components.js';
import { openSheet } from '../ui/sheet.js';
import { formatMoney, parseMoney, centsToDecimalString } from '../money.js';
import { toISODate, formatDateLong, formatMonthShort, monthKey } from '../dates.js';
import { routeParam } from '../route.js';
import { loadAccounts, loadAccountBalances, latestBalance } from '../accounts.js';
import {
  mortgageSummary, extraPaymentEffect, monthlyPayment, parseRate, validateMortgage, validateExtraPayment,
  loadMortgage, saveMortgage, deleteMortgage,
} from '../mortgage.js';
import { newId } from '../records.js';

const whole = { cents: false };
const monthYear = (iso) => formatMonthShort(monthKey(iso));

/** "28 years 1 month" */
export function durationText(months) {
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const part = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  if (!years) return part(rest, 'month');
  return rest ? `${part(years, 'year')} ${part(rest, 'month')}` : part(years, 'year');
}

function progressBar(percent, label) {
  const fill = h('span', { class: 'progress-fill' });
  fill.style.width = `${percent}%`;
  return h('div', { class: 'progress-bar', role: 'img', 'aria-label': label }, fill);
}

function keyValue(title, amount, subtitle = null, onClick = null) {
  return listRow({ title, subtitle, amount, onClick });
}

/** Ask for a positive number of months. */
function parseMonths(text) {
  const s = String(text ?? '').trim();
  return /^\d{1,4}$/.test(s) ? Number(s) : NaN;
}

/** The extra payment calculator (what-if only). */
function calculator(details, statements, today) {
  const state = { mode: 'monthly' };
  const amount = amountInput({ name: 'extra', placeholder: '0.00', 'aria-label': 'Extra amount' });
  const result = h('p', { class: 'calc-result', 'aria-live': 'polite' });
  const update = () => {
    const cents = parseMoney(amount.value);
    if (!(cents > 0)) {
      result.textContent = 'Enter an amount to see the difference.';
      return;
    }
    const effect = extraPaymentEffect(details, statements, today,
      state.mode === 'monthly' ? { monthlyCents: cents } : { oneOffCents: cents });
    if (!effect) {
      result.textContent = 'Nothing left to pay off.';
      return;
    }
    setChildren(result,
      h('strong', {}, `Paid off ${monthYear(effect.payoffDate)}`),
      effect.monthsSaved > 0 ? `, ${durationText(effect.monthsSaved)} sooner. ` : '. ',
      `Saves ${formatMoney(effect.interestSavedCents, whole)} in interest.`);
  };
  amount.addEventListener('input', update);
  update();
  return card(
    h('div', { class: 'calc-controls' },
      segmented({
        label: 'How often',
        options: [{ value: 'monthly', label: 'Every month' }, { value: 'once', label: 'Once' }],
        selected: state.mode,
        onChange: (value) => { state.mode = value; update(); },
      }),
      listGroup(fieldRow('Extra', amount))),
    result,
    footnote('A what-if only: nothing is saved. “Once” is paid with the next payment.'),
  );
}

/**
 * The mortgage screen's sections for an account with loan details.
 * ctx: { account, details, entries (statement balances), today, refresh, navigate,
 *        openStatementSheet, statementRows (list rows for the statements) }
 */
export async function mortgageSections({ account, details, entries, today, refresh, navigate, openStatementSheet, statementRows }) {
  const summary = mortgageSummary(details, entries, today);
  const accounts = await loadAccounts();
  const property = accounts.find((a) => a.id === details.propertyAccountId && a.type === 'property') ?? null;
  const propertyBalance = property ? latestBalance(await loadAccountBalances(property.id)) : null;
  const edit = () => openMortgageSheet(account, details, { accounts, onSaved: refresh });

  const top = card(
    h('p', { class: 'card-label' }, 'Balance'),
    h('p', { class: 'summary-value num' }, formatMoney(summary.balanceCents ? -summary.balanceCents : 0)),
    h('p', { class: 'card-sub num' }, `Original amount ${formatMoney(details.principalCents)}`),
    progressBar(summary.paidOffPercent, `${summary.paidOffPercent.toFixed(1)}% paid off`),
    chipRow(
      chip(`${summary.paidOffPercent.toFixed(1)}% paid off`, summary.balanceCents === 0 ? 'positive' : 'neutral'),
      summary.payoffDate ? chip(summary.balanceCents === 0 ? `Paid off ${monthYear(summary.payoffDate)}` : `Payoff ${monthYear(summary.payoffDate)}`) : chip('No payoff date', 'warning'),
    ),
  );

  let next = null;
  if (!summary.paidOff) {
    next = card(
      h('p', { class: 'card-label' }, 'Check the loan details'),
      h('p', { class: 'card-sub' }, 'At this payment the loan is never paid off: the payment doesn’t cover the interest on the current balance.'),
      button('Edit loan details', { onClick: edit }),
    );
  } else if (summary.nextPayment) {
    const p = summary.nextPayment;
    const escrow = details.escrowCents > 0 ? details.escrowCents : 0;
    next = card(
      h('p', { class: 'card-label' }, `Next payment · ${formatDateLong(p.date)}`),
      h('p', { class: 'summary-value num' }, formatMoney(p.paymentCents + escrow)),
      escrow ? h('p', { class: 'card-sub num' }, `${formatMoney(p.paymentCents)} principal and interest + ${formatMoney(escrow)} escrow`) : null,
      stackedBar([
        { color: 'indigo', value: p.principalCents, label: 'Principal' },
        { color: 'amber', value: p.interestCents, label: 'Interest' },
      ], { label: `Principal ${formatMoney(p.principalCents)}, interest ${formatMoney(p.interestCents)}` }),
      h('div', { class: 'split-legend', 'aria-hidden': 'true' },
        h('span', { class: 'split-item' }, h('span', { class: 'split-swatch cat-indigo' }), 'Principal ', h('strong', { class: 'num' }, formatMoney(p.principalCents))),
        h('span', { class: 'split-item' }, h('span', { class: 'split-swatch cat-amber' }), 'Interest ', h('strong', { class: 'num' }, formatMoney(p.interestCents)))),
    );
  }

  const soFar = listGroup(
    keyValue('Principal paid', formatMoney(summary.principalPaidCents)),
    keyValue('Interest paid', formatMoney(summary.interestPaidCents)),
    summary.paidOff ? keyValue('Interest remaining', formatMoney(summary.interestRemainingCents), 'Scheduled payments only') : null,
    summary.paidOff && summary.paymentsLeft ? keyValue('Payments left', String(summary.paymentsLeft), durationText(summary.paymentsLeft)) : null,
  );

  const equity = property && propertyBalance ? [
    sectionHeader('Home equity'),
    card(
      h('p', { class: 'summary-value num' }, formatMoney(propertyBalance.balanceCents - summary.balanceCents)),
      h('p', { class: 'card-sub num' }, `${property.name} ${formatMoney(propertyBalance.balanceCents, whole)} − mortgage ${formatMoney(summary.balanceCents, whole)}`),
    ),
  ] : null;

  const extras = [...(details.extraPayments ?? [])].sort((a, b) => (a.date < b.date ? 1 : -1));
  const termYears = details.termMonths % 12 === 0 ? ` (${durationText(details.termMonths)})` : '';

  return [
    top,
    next,
    sectionHeader('So far'),
    soFar,
    equity,
    summary.paidOff && summary.nextPayment ? [sectionHeader('Extra payment calculator'), calculator(details, entries, today)] : null,
    sectionHeader('Extra payments', { text: 'Add', onClick: () => openExtraPaymentSheet(details, null, { onSaved: refresh }) }),
    extras.length
      ? listGroup(extras.map((x) => listRow({
        title: formatDateLong(x.date),
        amount: formatMoney(x.amountCents),
        amountSub: x.date > today ? 'Planned' : 'Extra principal',
        onClick: () => openExtraPaymentSheet(details, x, { onSaved: refresh }),
      })))
      : footnote('Extra principal payments you’ve made. Each lowers the balance on its date.'),
    sectionHeader('Statement balances', { text: 'Update', onClick: openStatementSheet }),
    statementRows.length ? listGroup(statementRows) : footnote('Enter the balance from a statement and the schedule continues from that real balance.'),
    sectionHeader('Loan details', { text: 'Edit', onClick: edit }),
    listGroup(
      keyValue('Interest rate', `${details.ratePercent}%`, null, edit),
      keyValue('Term', `${details.termMonths} months${termYears}`, null, edit),
      keyValue('Monthly payment', formatMoney(details.paymentCents), 'Principal and interest', edit),
      details.escrowCents > 0 ? keyValue('Escrow', formatMoney(details.escrowCents), 'Monthly, tracked separately', edit) : null,
      keyValue('First payment', formatDateLong(details.firstPaymentDate), null, edit),
      property ? keyValue('Home', property.name, null, edit) : null,
    ),
    listGroup(rowButton('Payment schedule', { onClick: () => navigate(`schedule/${encodeURIComponent(account.id)}`) })),
    footnote('Calculated as if each payment is made on its due date. Escrow doesn’t lower the balance.'),
  ];
}

/** Card shown on a mortgage account without loan details yet. */
export function setupCard(account, accounts, onSaved) {
  return card(
    h('p', { class: 'card-label' }, 'Loan details'),
    h('p', { class: 'card-sub' }, 'Add the loan’s details to see the payoff date, interest, payment schedule and an extra payment calculator.'),
    button('Set up mortgage', { onClick: () => openMortgageSheet(account, null, { accounts, onSaved }) }),
  );
}

/** Add or edit the loan details of a mortgage account. */
export function openMortgageSheet(account, existing, { accounts, onSaved }) {
  const properties = accounts.filter((a) => a.type === 'property' && !a.archived);
  const principal = amountInput({ name: 'principal', placeholder: '0.00', value: existing ? centsToDecimalString(existing.principalCents) : null });
  const rate = amountInput({ name: 'rate', placeholder: '6.5', value: existing ? String(existing.ratePercent) : null });
  const term = textInput({ name: 'term', inputmode: 'numeric', class: 'field-control field-amount num', placeholder: '360', value: String(existing?.termMonths ?? 360) });
  const first = dateInput({ name: 'date', value: existing?.firstPaymentDate ?? null });
  const payment = amountInput({ name: 'payment', value: existing ? centsToDecimalString(existing.paymentCents) : null });
  const escrow = amountInput({ name: 'escrow', placeholder: 'Optional', value: existing?.escrowCents ? centsToDecimalString(existing.escrowCents) : null });
  const home = properties.length ? selectInput(
    [{ value: '', label: 'None' }, ...properties.map((p) => ({ value: p.id, label: p.name }))],
    { name: 'home', value: existing ? (existing.propertyAccountId ?? '') : properties[0].id },
  ) : null;
  const error = formError();

  const calculated = () => {
    const p = parseMoney(principal.value);
    const r = parseRate(rate.value);
    const n = parseMonths(term.value);
    return p > 0 && Number.isFinite(r) && r !== null && n > 0 ? monthlyPayment(p, r, n) : null;
  };
  // The payment follows the amount, rate and term until it is changed by hand.
  let edited = existing ? existing.paymentCents !== monthlyPayment(existing.principalCents, existing.ratePercent, existing.termMonths) : false;
  const hint = footnote('');
  const sync = () => {
    const calc = calculated();
    if (!edited && calc) payment.value = centsToDecimalString(calc);
    hint.textContent = calc
      ? `Calculated: ${formatMoney(calc)} a month. Change it to match your statement if it differs.`
      : 'The monthly payment is calculated from the amount, rate and term.';
  };
  for (const input of [principal, rate, term]) input.addEventListener('input', sync);
  payment.addEventListener('input', () => { edited = payment.value.trim() !== ''; if (!edited) sync(); });
  sync();

  openSheet({
    title: existing ? 'Loan details' : 'Set up mortgage',
    focus: existing ? null : principal,
    body: [
      listGroup(fieldRow('Original amount', principal), fieldRow('Interest rate %', rate), fieldRow('Term (months)', term), fieldRow('First payment', first)),
      listGroup(fieldRow('Monthly payment', payment), fieldRow('Escrow', escrow)),
      hint,
      home ? listGroup(fieldRow('Home', home)) : null,
      home ? footnote('Home equity is the home’s value minus the mortgage balance.') : null,
      error,
    ],
    onSave: async () => {
      const record = {
        ...(existing ?? { id: newId(), accountId: account.id, extraPayments: [] }),
        principalCents: parseMoney(principal.value),
        ratePercent: parseRate(rate.value),
        termMonths: parseMonths(term.value),
        firstPaymentDate: first.value,
        paymentCents: parseMoney(payment.value) ?? calculated(),
        escrowCents: escrow.value.trim() ? parseMoney(escrow.value) : null,
        propertyAccountId: home?.value || null,
      };
      const problem = validateMortgage({ ...record, ratePercent: record.ratePercent ?? NaN });
      if (problem) {
        error.textContent = problem.message;
        error.hidden = false;
        ({ principal, rate, term, date: first, payment, escrow })[problem.field]?.focus();
        return false;
      }
      await saveMortgage(record);
      await onSaved?.();
      return true;
    },
    deleteLabel: 'Remove loan details',
    deleteMessage: existing ? 'Remove the loan details and extra payments? The account and its statement balances are kept.' : null,
    onDelete: existing ? async () => {
      await deleteMortgage(existing.id);
      await onSaved?.();
    } : null,
  });
}

/** Add (extra null) or edit an extra principal payment. */
export function openExtraPaymentSheet(details, extra, { onSaved }) {
  const amount = amountInput({ name: 'amount', value: extra ? centsToDecimalString(extra.amountCents) : null });
  const date = dateInput({ name: 'date', value: extra?.date ?? toISODate() });
  const error = formError();
  const others = (details.extraPayments ?? []).filter((x) => x !== extra);
  openSheet({
    title: extra ? 'Edit extra payment' : 'Add extra payment',
    focus: extra ? null : amount,
    body: [
      listGroup(fieldRow('Amount', amount), fieldRow('Date', date)),
      footnote('Extra money paid toward principal. It lowers the balance on its date.'),
      error,
    ],
    onSave: async () => {
      const record = { amountCents: parseMoney(amount.value), date: date.value };
      const problem = validateExtraPayment(record);
      if (problem) {
        error.textContent = problem.message;
        error.hidden = false;
        ({ amount, date })[problem.field]?.focus();
        return false;
      }
      await saveMortgage({ ...details, extraPayments: [...others, record] });
      await onSaved?.();
      return true;
    },
    deleteLabel: 'Delete extra payment',
    deleteMessage: extra ? `Delete the extra payment of ${formatMoney(extra.amountCents)} on ${formatDateLong(extra.date)}?` : null,
    onDelete: extra ? async () => {
      await saveMortgage({ ...details, extraPayments: others });
      await onSaved?.();
    } : null,
  });
}

// ---------- Payment schedule screen ----------

function scheduleTable(rows, today) {
  const body = h('tbody', {});
  let year = null;
  let markedToday = false;
  for (const r of rows) {
    if (!markedToday && r.date > today) {
      markedToday = true;
      body.append(h('tr', { class: 'amort-today' }, h('td', { colspan: 5 }, `Today · ${formatDateLong(today)}`)));
    }
    if (r.date.slice(0, 4) !== year) {
      year = r.date.slice(0, 4);
      body.append(h('tr', { class: 'amort-year' }, h('th', { colspan: 5, scope: 'rowgroup' }, year)));
    }
    const [y, m] = r.date.split('-').map(Number);
    body.append(h('tr', { class: ['amort-row', r.date <= today && 'is-past'] },
      h('th', { scope: 'row' }, new Intl.DateTimeFormat('en-US', { month: 'short' }).format(new Date(y, m - 1, 1))),
      h('td', {}, formatMoney(r.paymentCents)),
      h('td', {}, formatMoney(r.principalCents)),
      h('td', {}, formatMoney(r.interestCents)),
      h('td', {}, formatMoney(r.balanceCents))));
    // Extra principal and statement balances get their own line, so columns stay narrow.
    const notes = [
      r.extraCents ? `Extra principal ${formatMoney(r.extraCents)}` : null,
      r.statementCents != null ? `Statement balance ${formatMoney(r.statementCents)}` : null,
    ].filter(Boolean);
    if (notes.length) body.append(h('tr', { class: ['amort-note-row', r.date <= today && 'is-past'] }, h('td', { colspan: 5 }, notes.join(' · '))));
  }
  return h('div', { class: 'amort-wrap' },
    h('table', { class: 'amort-table num' },
      h('caption', { class: 'visually-hidden' }, 'Payment schedule: month, payment, principal, interest and balance after the payment'),
      h('thead', {}, h('tr', {},
        h('th', { scope: 'col' }, 'Month'), h('th', { scope: 'col' }, 'Payment'), h('th', { scope: 'col' }, 'Principal'),
        h('th', { scope: 'col' }, 'Interest'), h('th', { scope: 'col' }, 'Balance'))),
      body));
}

export const scheduleScreen = {
  async render(view, { navigate }) {
    const id = routeParam(window.location.hash);
    const [accounts, details, entries] = await Promise.all([loadAccounts(), loadMortgage(id), loadAccountBalances(id)]);
    if (!view.isConnected) return;
    const account = accounts.find((a) => a.id === id);
    const back = headerButton({ iconName: 'chevron-left', label: 'Back to the mortgage', onClick: () => navigate(account ? `account/${encodeURIComponent(id)}` : 'accounts') });
    if (!account || !details) {
      setChildren(view, screenHeader({ title: 'Payment schedule', leading: back }),
        emptyState({ title: 'No loan details', text: 'Set up the mortgage on its account screen first.' }));
      return;
    }
    const today = toISODate();
    const summary = mortgageSummary(details, entries, today);
    const rows = summary.schedule.rows;
    setChildren(view,
      screenHeader({ title: 'Payment schedule', leading: back }),
      footnote(`${account.name}: ${rows.length} payments${summary.payoffDate ? `, the last in ${monthYear(summary.payoffDate)}` : ''}. Earlier months are greyed out.`),
      rows.length ? scheduleTable(rows, today) : emptyState({ title: 'No payments', text: 'Check the loan details.' }),
    );
    view.querySelector('.amort-today')?.scrollIntoView({ block: 'start' });
  },
};
