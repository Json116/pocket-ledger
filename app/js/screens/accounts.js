// Accounts tab: totals, then assets and liabilities with their current balances.
// Tap an account for its history (screens/account.js).
import { h, setChildren } from '../ui/dom.js';
import { screenHeader, sectionHeader, card, listGroup, listRow, emptyState, footnote } from '../ui/components.js';
import { formatMoney } from '../money.js';
import { toISODate } from '../dates.js';
import { formatDay } from '../format.js';
import { ACCOUNT_TYPES, isLiability, accountSummaries, groupTotals, loadAccounts, loadBalances } from '../accounts.js';
import { openAccountSheet, balanceText } from './account.js';

let accountsCache = [];
let navigateTo = null;

function accountRow({ account, balanceCents, date, staleDays }) {
  const type = ACCOUNT_TYPES[account.type];
  const apy = account.type === 'savings' && account.apyPercent ? ` · ${account.apyPercent}% APY` : '';
  return listRow({
    iconName: type.icon,
    color: type.color,
    title: account.name,
    subtitle: `${type.label}${apy}`,
    amount: balanceText(account, balanceCents),
    amountSub: date ? (staleDays ? `${staleDays} days ago` : formatDay(date)) : 'No balance',
    amountSubTone: date && !staleDays ? 'muted' : 'warning',
    onClick: () => navigateTo(`account/${encodeURIComponent(account.id)}`),
  });
}

function totalBlock(label, value) {
  return h('div', { class: 'account-total' },
    h('p', { class: 'card-label' }, label),
    h('p', { class: 'account-total-value num' }, value));
}

async function draw(view) {
  const [accounts, balances] = await Promise.all([loadAccounts(), loadBalances()]);
  if (!view.isConnected) return;
  accountsCache = accounts;
  const summaries = accountSummaries(accounts, balances, toISODate());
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
