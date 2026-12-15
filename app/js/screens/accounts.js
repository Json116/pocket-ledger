// Accounts tab: totals, then assets and liabilities with their current balances.
// Tap an account for its history (screens/account.js).
import { h, setChildren } from '../ui/dom.js';
import { screenHeader, sectionHeader, card, listGroup, listRow, emptyState, footnote } from '../ui/components.js';
import { formatMoney } from '../money.js';
import { toISODate } from '../dates.js';
import { formatDay } from '../format.js';
import { ACCOUNT_TYPES, isLiability, accountSummaries, groupTotals, loadAccounts, loadBalances } from '../accounts.js';
import { loadMortgages } from '../mortgage.js';
import { loadAllCardTransactions } from '../cards.js';
import { portfolio, valueByAccount, loadHoldings, loadTrades, loadPrices } from '../investments.js';
import { loadCategories } from '../categories.js';
import { formatMonthShort, monthKey } from '../dates.js';
import { openAccountSheet, balanceText } from './account.js';

let accountsCache = [];
let navigateTo = null;

function accountRow({ account, balanceCents, date, staleDays, mortgage, card, holdings }) {
  const type = ACCOUNT_TYPES[account.type];
  let detail = '';
  if (account.type === 'savings' && account.apyPercent) detail = ` · ${account.apyPercent}% APY`;
  if (mortgage) detail = ` · ${mortgage.details.ratePercent}%`;
  let amountSub = date ? (staleDays ? `${staleDays} days ago` : formatDay(date)) : 'No balance';
  let tone = date && !staleDays ? 'muted' : 'warning';
  if (card && !date && balanceCents != null) amountSub = 'No statement';
  if (holdings) {
    amountSub = `${holdings.count} holding${holdings.count === 1 ? '' : 's'}`;
    tone = 'muted';
  }
  if (mortgage) {
    const payoff = mortgage.summary.payoffDate;
    amountSub = !payoff ? 'Check details' : balanceCents === 0 ? 'Paid off' : `Payoff ${formatMonthShort(monthKey(payoff))}`;
    tone = payoff ? 'muted' : 'warning';
  }
  return listRow({
    iconName: type.icon,
    color: type.color,
    title: account.name,
    subtitle: `${type.label}${detail}`,
    amount: balanceText(account, balanceCents),
    amountSub,
    amountSubTone: tone,
    onClick: () => navigateTo(`account/${encodeURIComponent(account.id)}`),
  });
}

function totalBlock(label, value) {
  return h('div', { class: 'account-total' },
    h('p', { class: 'card-label' }, label),
    h('p', { class: 'account-total-value num' }, value));
}

async function draw(view) {
  const [accounts, balances, mortgages, cardTransactions, categories, holdings, trades, prices] = await Promise.all([
    loadAccounts(), loadBalances(), loadMortgages(), loadAllCardTransactions(), loadCategories(),
    loadHoldings(), loadTrades(), loadPrices(),
  ]);
  const holdingValues = valueByAccount(portfolio(holdings, trades, new Map(prices.map((p) => [p.ticker, p]))).holdings);
  if (!view.isConnected) return;
  accountsCache = accounts;
  const summaries = accountSummaries(accounts, balances, toISODate(), mortgages, {
    transactions: cardTransactions, categoriesById: new Map(categories.map((c) => [c.id, c])),
  }, holdingValues);
  const active = summaries.filter((s) => !s.account.archived);
  const assets = active.filter((s) => !isLiability(s.account));
  const liabilities = active.filter((s) => isLiability(s.account));
  const archived = summaries.filter((s) => s.account.archived);
  const totals = groupTotals(summaries);
  const staleCount = active.filter((s) => s.staleDays).length;

  setChildren(view,
    screenHeader({ title: 'Accounts' }),
    accounts.length ? card(h('div', { class: 'account-totals' },
      totalBlock('Assets', formatMoney(totals.assetsCents, { cents: false })),
      totalBlock('Liabilities', formatMoney(totals.liabilitiesCents ? -totals.liabilitiesCents : 0, { cents: false })))) : null,
    staleCount ? footnote(`${staleCount === 1 ? '1 balance hasn’t' : `${staleCount} balances haven’t`} been updated in over 30 days.`) : null,
    accounts.length ? null : emptyState({ title: 'No accounts yet', text: 'Tap + to add savings, a mortgage, loans or other assets.' }),
    assets.length ? [sectionHeader('Assets'), listGroup(assets.map(accountRow))] : null,
    liabilities.length ? [sectionHeader('Liabilities'), listGroup(liabilities.map(accountRow))] : null,
    archived.length ? [sectionHeader('Archived'), listGroup(archived.map(accountRow))] : null,
  );
}

export default {
  addLabel: 'Add account',
  onAdd: () => openAccountSheet(null, {
    accounts: accountsCache,
    onSaved: (saved) => navigateTo(`account/${encodeURIComponent(saved.id)}`),
  }),
  async render(view, { navigate }) {
    navigateTo = navigate;
    await draw(view);
  },
};
