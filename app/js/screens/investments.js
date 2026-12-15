// Investments tab: portfolio value, invested and gain, then the holdings. Tap a
// holding for its trades (screens/holding.js). Prices are typed in (manual) or come
// from the last trade until live prices arrive (build step 13).
import { h, setChildren } from '../ui/dom.js';
import { screenHeader, heroCard, card, sectionHeader, listGroup, listRow, emptyState, footnote } from '../ui/components.js';
import { formatMoney } from '../money.js';
import { formatShares, portfolio, loadHoldings, loadTrades, loadPrices } from '../investments.js';
import { loadAccounts } from '../accounts.js';
import { gainText } from './investment-format.js';
import { openHoldingSheet } from './holding.js';

let cache = { holdings: [], accounts: [] };
let navigateTo = null;

function holdingRow(row) {
  const { holding, position, price, valueCents } = row;
  const g = gainText(row.gainCents, row.percent, { compact: true });
  const closed = position.sharesMicro === 0;
  return listRow({
    iconName: 'trending-up',
    color: holding.priceSource === 'manual' ? 'teal' : 'indigo',
    title: holding.ticker,
    subtitle: closed
      ? 'Sold'
      : `${formatShares(position.sharesMicro)} × ${price ? formatMoney(price.priceCents) : '—'}`,
    amount: closed ? formatMoney(position.realizedCents, { sign: 'exceptZero' }) : formatMoney(valueCents),
    amountSub: closed ? 'Realized' : g.text,
    amountSubTone: closed ? 'muted' : g.tone,
    onClick: () => navigateTo(`holding/${encodeURIComponent(holding.id)}`),
  });
}

function totalBlock(label, value, sub = null) {
  return h('div', { class: 'account-total' },
    h('p', { class: 'card-label' }, label),
    h('p', { class: 'account-total-value num' }, value),
    sub ? h('p', { class: ['card-sub', 'num', `tone-${sub.tone}`] }, sub.text) : null);
}

async function draw(view) {
  const [holdings, trades, prices, accounts] = await Promise.all([loadHoldings(), loadTrades(), loadPrices(), loadAccounts()]);
  if (!view.isConnected) return;
  cache = { holdings, accounts };
  const p = portfolio(holdings, trades, new Map(prices.map((x) => [x.ticker, x])));
  const sorted = [...p.holdings].sort((a, b) => (a.holding.sortOrder ?? 0) - (b.holding.sortOrder ?? 0) || b.valueCents - a.valueCents);
  const open = sorted.filter((r) => r.position.sharesMicro > 0);
  const closed = sorted.filter((r) => r.position.sharesMicro === 0);
  const total = gainText(p.gainCents, p.percent);

  setChildren(view,
    screenHeader({ title: 'Investments' }),
    heroCard({
      label: 'Portfolio value',
      value: formatMoney(p.valueCents),
      chip: holdings.length ? `${total.text} all time` : null,
    }),
    holdings.length ? card(h('div', { class: 'account-totals' },
      totalBlock('Invested', formatMoney(p.costBasisCents, { cents: false })),
      totalBlock('Gain / loss', formatMoney(p.gainCents, { cents: false, sign: 'exceptZero' }), p.realizedCents ? { text: `Realized ${formatMoney(p.realizedCents, { cents: false, sign: 'exceptZero' })}`, tone: 'muted' } : null))) : null,
    holdings.length ? null : emptyState({ title: 'No holdings yet', text: 'Tap + to add a stock, fund or other investment with its first buy.' }),
    open.length ? [sectionHeader('Holdings'), listGroup(open.map(holdingRow))] : null,
    closed.length ? [sectionHeader('Sold'), listGroup(closed.map(holdingRow))] : null,
    holdings.length ? footnote('Cost basis and gains use the average cost method. For tracking only, not tax reporting.') : null,
  );
}

export default {
  addLabel: 'Add holding',
  onAdd: () => openHoldingSheet(null, {
    accounts: cache.accounts, holdings: cache.holdings,
    onSaved: (saved) => navigateTo(`holding/${encodeURIComponent(saved.id)}`),
  }),
  async render(view, { navigate }) {
    navigateTo = navigate;
    await draw(view);
  },
};
