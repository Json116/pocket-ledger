// One account (#/account/<id>): balance, savings projection, history chart and the
// list of balance updates. Also the add/edit account and balance sheets used by the
// Accounts tab.
import { h, setChildren } from '../ui/dom.js';
import {
  screenHeader, headerButton, sectionHeader, card, listGroup, listRow, chip, chipRow, footnote,
  emptyState, formError, fieldRow, fieldBlock, textInput, amountInput, selectInput, dateInput, segmented, button,
} from '../ui/components.js';
import { lineChart } from '../ui/charts.js';
import { openSheet } from '../ui/sheet.js';
import { formatMoney, formatMoneyCompact, parseMoney, centsToDecimalString } from '../money.js';
import { toISODate, formatDateLong } from '../dates.js';
import { niceRange } from '../budget-charts.js';
import { routeParam } from '../route.js';
import { loadMortgage } from '../mortgage.js';
import { mortgageSections, setupCard } from './mortgage.js';
import { cardBalance, isCard, loadCardTransactions } from '../cards.js';
import { loadCategories } from '../categories.js';
import { formatDay } from '../format.js';
import { portfolio, formatShares, loadHoldings, loadTrades, loadPrices } from '../investments.js';
import { gainText } from './investment-format.js';
import {
  ACCOUNT_TYPES, ACCOUNT_NAME_MAX, isLiability, latestBalance, staleDays, signedBalance, balanceHistory,
  apyProjection, historyPoints, validateAccount, validateBalance, parseApy, loadAccounts, loadAccountBalances,
  saveAccount, saveBalance, deleteBalance, deleteAccount,
} from '../accounts.js';

const whole = { cents: false };

/** "$12,000.00" for assets, "−$8,600.00" for liabilities; "—" with no balance yet. */
export function balanceText(account, cents, options = {}) {
  return cents == null ? '—' : formatMoney(signedBalance(account, cents), options);
}

export function balanceLabel(type) {
  return ACCOUNT_TYPES[type]?.group === 'liability' ? 'Amount owed' : 'Balance';
}

function changeText(changeCents) {
  if (changeCents == null) return { text: 'First entry', tone: 'muted' };
  if (changeCents === 0) return { text: 'No change', tone: 'muted' };
  return {
    text: `${changeCents > 0 ? '▲' : '▼'} ${formatMoney(changeCents, { sign: 'always' })}`,
    tone: changeCents > 0 ? 'positive' : 'negative',
  };
}

let currentView = null;

async function draw(view, id, navigate) {
  const [accounts, entries, details, cardTransactions, categories] = await Promise.all([
    loadAccounts(), loadAccountBalances(id), loadMortgage(id), loadCardTransactions(id), loadCategories(),
  ]);
  if (!view.isConnected) return;
  const account = accounts.find((a) => a.id === id);
  const back = headerButton({ iconName: 'chevron-left', label: 'Back to Accounts', onClick: () => navigate('accounts') });
  if (!account) {
    setChildren(view, screenHeader({ title: 'Account', leading: back }),
      emptyState({ title: 'Account not found', text: 'It may have been deleted.' }));
    return;
  }
  const today = toISODate();
  const latest = latestBalance(entries);
  const stale = staleDays(latest?.date, today);
  const type = ACCOUNT_TYPES[account.type];
  const refresh = () => draw(view, id, navigate);
  const projection = account.type === 'savings' && latest
    ? apyProjection(latest.balanceCents, account.apyPercent, (c) => formatMoney(c, whole)) : null;

  const summary = card(
    h('p', { class: 'card-label' }, 'Balance'),
    h('p', { class: 'summary-value num' }, balanceText(account, latest?.balanceCents ?? null)),
    chipRow(
      chip(account.archived ? `${type.label} · Archived` : type.label),
      latest ? (stale
        ? chip(`Not updated in ${stale} days`, 'warning')
        : chip(`Updated ${formatDateLong(latest.date)}`)) : chip('No balance yet', 'warning'),
    ),
    projection ? h('p', { class: 'account-projection' }, projection) : null,
  );

  const history = balanceHistory(account, entries);
  const header = screenHeader({
    title: account.name,
    leading: back,
    actions: [headerButton({ iconName: 'pencil', label: 'Edit account', onClick: () => openAccountSheet(account, { accounts, onSaved: refresh, onDeleted: () => navigate('accounts') }) })],
  });
  const historyRows = history.map(({ entry, changeCents }) => {
    const change = changeText(changeCents);
    return listRow({
      title: formatDateLong(entry.date),
      amount: balanceText(account, entry.balanceCents),
      amountSub: change.text,
      amountSubTone: change.tone,
      onClick: () => openBalanceSheet(account, entry, { onSaved: refresh }),
    });
  });

  // A mortgage with loan details: its balance comes from the schedule; balance
  // entries are statement balances the schedule continues from.
  if (account.type === 'mortgage' && details) {
    const sections = await mortgageSections({
      account, details, entries, today, refresh, navigate,
      openStatementSheet: () => openBalanceSheet(account, null, { onSaved: refresh, statement: true }),
      statementRows: historyRows,
    });
    if (!view.isConnected) return;
    setChildren(view, header, sections);
    return;
  }

  // An account with holdings in it: its balance is their value.
  const [holdings, trades, prices] = await Promise.all([loadHoldings(), loadTrades(), loadPrices()]);
  if (!view.isConnected) return;
  const inAccount = holdings.filter((x) => x.accountId === account.id && !x.archived);
  if (inAccount.length) {
    const p = portfolio(inAccount, trades, new Map(prices.map((x) => [x.ticker, x])));
    const g = gainText(p.gainCents, p.percent);
    setChildren(view, header,
      card(
        h('p', { class: 'card-label' }, 'Balance'),
        h('p', { class: 'summary-value num' }, formatMoney(p.valueCents)),
        h('p', { class: ['card-sub', 'num', `tone-${g.tone}`] }, `${g.text} ${p.gainCents < 0 ? 'loss' : 'gain'}`),
        h('p', { class: 'card-sub num' }, `Invested ${formatMoney(p.costBasisCents, whole)}`),
        chipRow(chip(type.label), chip(`From ${inAccount.length} holding${inAccount.length === 1 ? '' : 's'}`)),
      ),
      sectionHeader('Holdings'),
      listGroup(p.holdings.map((r) => {
        const rg = gainText(r.gainCents, r.percent, { compact: true });
        return listRow({
          iconName: 'trending-up', color: r.holding.priceSource === 'manual' ? 'teal' : 'indigo',
          title: r.holding.ticker,
          subtitle: `${formatShares(r.position.sharesMicro)} × ${r.price ? formatMoney(r.price.priceCents) : '—'}`,
          amount: formatMoney(r.valueCents), amountSub: rg.text, amountSubTone: rg.tone,
          onClick: () => navigate(`holding/${encodeURIComponent(r.holding.id)}`),
        });
      })),
      footnote('This account’s balance comes from its holdings in Investments. To go back to updating it by hand, set those holdings to no account.'),
    );
    return;
  }

  if (isCard(account)) {
    setChildren(view, header, cardSections({ account, entries, cardTransactions, categories, today, historyRows, refresh }));
    return;
  }

  let chart = null;
  if (entries.length >= 2) {
    const points = historyPoints(entries);
    const values = points.map((p) => p.entry.balanceCents);
    const axis = niceRange(Math.min(...values), Math.max(...values));
    chart = card(lineChart({
      label: `${account.name}: ${isLiability(account) ? 'amount owed' : 'balance'} over time`,
      min: axis.minCents,
      max: axis.maxCents,
      topLabel: formatMoneyCompact(axis.maxCents),
      bottomLabel: formatMoneyCompact(axis.minCents),
      points: points.map((p) => ({
        x: p.x,
        value: p.entry.balanceCents,
        label: formatDateLong(p.entry.date),
        valueText: isLiability(account) ? `Owed ${formatMoney(p.entry.balanceCents)}` : formatMoney(p.entry.balanceCents),
      })),
    }));
  }

  setChildren(view,
    header,
    account.type === 'mortgage' ? setupCard(account, accounts, refresh) : null,
    summary,
    button('Update balance', { onClick: () => openBalanceSheet(account, null, { latest, onSaved: refresh }) }),
    sectionHeader('History'),
    chart,
    entries.length === 1 ? footnote('The chart appears after your second update.') : null,
    historyRows.length ? listGroup(historyRows) : emptyState({ title: 'No balance yet', text: 'Tap Update balance to add one.' }),
    footnote('Update balances by hand from your statements. Budget transactions don’t change them.'),
  );
}

/**
 * A credit card: its balance is the latest statement plus purchases and minus card
 * payments made since (entered in Budget). Statements are the card's balance entries.
 */
function cardSections({ account, entries, cardTransactions, categories, today, historyRows, refresh }) {
  const categoriesById = new Map(categories.map((c) => [c.id, c]));
  const bal = cardBalance(entries, cardTransactions, categoriesById, today);
  const hasAny = bal.statement || bal.activity.length;
  const stale = staleDays(bal.statement?.date, today);
  // What you owe, worked out: statement + purchases − payments since.
  const parts = [
    bal.statement ? `Owed: ${formatMoney(bal.statement.balanceCents)} statement (${formatDay(bal.statement.date)})` : 'Owed: no statement yet',
    bal.purchasesCents ? `+ ${formatMoney(bal.purchasesCents)} purchases` : null,
    bal.paymentsCents ? `− ${formatMoney(bal.paymentsCents)} payments` : null,
  ].filter(Boolean);

  return [
    card(
      h('p', { class: 'card-label' }, 'Balance'),
      h('p', { class: 'summary-value num' }, hasAny ? balanceText(account, bal.balanceCents) : '—'),
      h('p', { class: 'card-sub num' }, parts.join(' ')),
      chipRow(
        chip(account.archived ? 'Credit card · Archived' : 'Credit card'),
        bal.statement
          ? (stale ? chip(`Statement ${stale} days old`, 'warning') : chip(`Statement ${formatDateLong(bal.statement.date)}`))
          : chip('No statement yet', 'warning'),
      ),
    ),
    button('Update from statement', { onClick: () => openBalanceSheet(account, null, { latest: bal.statement, onSaved: refresh, statement: true }) }),
    sectionHeader(bal.statement ? 'Since the statement' : 'Purchases and payments'),
    bal.activity.length
      ? listGroup(bal.activity.map((t) => {
        const category = categoriesById.get(t.categoryId);
        const payment = category.kind === 'transfer';
        return listRow({
          iconName: category.icon,
          color: category.color,
          title: t.note || category.name,
          subtitle: `${formatDay(t.date)}${t.note ? ` · ${category.name}` : ''}`,
          // As it changes the balance (and net worth), like the rest of the app:
          // a purchase is −, a payment +.
          amount: payment ? formatMoney(t.amountCents, { sign: 'always' }) : formatMoney(-t.amountCents),
          amountSub: payment ? 'Payment' : 'Purchase',
          amountSubTone: payment ? 'positive' : 'muted',
        });
      }))
      : footnote('Nothing yet. In Budget, choose this card under “Paid with” on an expense, or add a Card payment.'),
    sectionHeader('Statements'),
    historyRows.length ? listGroup(historyRows) : footnote('Enter the balance from your statement. Purchases and payments after its date are added from Budget.'),
    footnote('Interest and fees show up with your next statement.'),
  ];
}

/** Add (entry null) or edit one balance entry. */
export function openBalanceSheet(account, entry, { latest = null, onSaved, statement = false } = {}) {
  const today = toISODate();
  const label = balanceLabel(account.type);
  const amount = amountInput({
    name: 'amount',
    value: entry ? centsToDecimalString(entry.balanceCents) : null,
    placeholder: latest ? centsToDecimalString(latest.balanceCents) : '0.00',
  });
  const date = dateInput({ name: 'date', value: entry?.date ?? today, max: today });
  const error = formError();
  openSheet({
    title: entry ? 'Edit balance' : (statement ? 'Statement balance' : 'Update balance'),
    focus: entry ? null : amount,
    body: [
      listGroup(fieldRow(label, amount), fieldRow('Date', date)),
      footnote(isCard(account)
        ? 'The balance on your statement. Purchases and payments in Budget after this date are added to it; ones on or before it are already included.'
        : statement || account.type === 'mortgage'
        ? 'The balance after that day’s payment, from your statement. The schedule continues from it.'
        : isLiability(account)
        ? 'Enter what you owe as a positive number, as on your statement. One entry per day: a date that already has one is replaced.'
        : 'One entry per day: a date that already has one is replaced.'),
      error,
    ],
    onSave: async () => {
      const record = { ...(entry ?? {}), accountId: account.id, balanceCents: parseMoney(amount.value, { allowNegative: true }), date: date.value };
      const problem = validateBalance(record, today);
      if (problem) {
        error.textContent = problem.message;
        error.hidden = false;
        ({ amount, date })[problem.field]?.focus();
        return false;
      }
      await saveBalance(record);
      await onSaved?.();
      return true;
    },
    deleteLabel: 'Delete entry',
    deleteMessage: entry ? `Delete the balance from ${formatDateLong(entry.date)}?` : null,
    onDelete: entry ? async () => {
      await deleteBalance(entry.id);
      await onSaved?.();
    } : null,
  });
}

/**
 * Add (existing null) or edit an account. A new account starts with a balance.
 * accounts: all accounts (for the duplicate-name check and sort order).
 */
export function openAccountSheet(existing, { accounts, onSaved, onDeleted } = {}) {
  const today = toISODate();
  const state = { archived: existing?.archived ?? false };
  const name = textInput({ name: 'name', placeholder: 'e.g. Savings', maxlength: ACCOUNT_NAME_MAX, value: existing?.name ?? null });
  const type = selectInput(Object.entries(ACCOUNT_TYPES).map(([value, t]) => ({ value, label: t.label })), { name: 'type', value: existing?.type ?? 'savings' });
  const apy = amountInput({ name: 'apy', placeholder: 'Optional', value: existing?.apyPercent != null ? String(existing.apyPercent) : null });
  const apyRow = fieldRow('APY %', apy);
  const amount = amountInput({ name: 'amount' });
  const amountRow = fieldRow(balanceLabel(type.value), amount);
  const date = dateInput({ name: 'date', value: today, max: today });
  const error = formError();

  const sync = () => {
    apyRow.hidden = type.value !== 'savings';
    amountRow.querySelector('label').textContent = balanceLabel(type.value);
  };
  type.addEventListener('change', sync);
  sync();

  const body = [listGroup(fieldRow('Name', name), fieldRow('Type', type), apyRow)];
  if (!existing) {
    body.push(listGroup(amountRow, fieldRow('As of', date)));
    body.push(footnote('For a loan or card, enter what you owe as a positive number.'));
  } else {
    body.push(listGroup(fieldBlock('Status', segmented({
      label: 'Status',
      options: [{ value: 'active', label: 'Active' }, { value: 'archived', label: 'Archived' }],
      selected: state.archived ? 'archived' : 'active',
      onChange: (value) => { state.archived = value === 'archived'; },
    }))));
    body.push(footnote('Archived accounts are kept with their history but left out of totals.'));
  }
  body.push(error);

  openSheet({
    title: existing ? 'Edit account' : 'Add account',
    focus: existing ? null : name,
    body,
    onSave: async () => {
      const apyPercent = type.value === 'savings' ? parseApy(apy.value) : null;
      const fail = (problem, fields) => {
        error.textContent = problem.message;
        error.hidden = false;
        fields[problem.field]?.focus();
        return false;
      };
      const others = accounts.filter((a) => a.id !== existing?.id);
      const problem = validateAccount({ name: name.value, type: type.value, apyPercent }, others);
      if (problem) return fail(problem, { name, type, apy });
      const record = {
        ...(existing ?? { sortOrder: Math.max(-1, ...accounts.map((a) => a.sortOrder ?? 0)) + 1 }),
        name: name.value, type: type.value, apyPercent, archived: state.archived,
      };
      let first = null;
      if (!existing) {
        first = { balanceCents: parseMoney(amount.value, { allowNegative: true }), date: date.value };
        const balanceProblem = validateBalance(first, today);
        if (balanceProblem) return fail(balanceProblem, { amount, date });
      }
      const saved = await saveAccount(record, first);
      await onSaved?.(saved);
      return true;
    },
    deleteLabel: 'Delete account',
    deleteMessage: existing ? `Delete “${existing.name}” and its balance history? This can’t be undone.` : null,
    onDelete: existing ? async () => {
      await deleteAccount(existing.id);
      await onDeleted?.();
    } : null,
  });
}

export default {
  async render(view, { navigate }) {
    currentView = view;
    await draw(view, routeParam(window.location.hash), navigate);
  },
};
