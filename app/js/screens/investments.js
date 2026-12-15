// Investments tab: portfolio value with today's change, invested and gain, then the
// holdings. Tap a holding for its trades (screens/holding.js). Live prices update when
// the app opens (if older than 15 minutes), with Refresh, or by pulling down; if they
// can't, the last prices stay with their time and a short message. The hero chart shows
// value (solid) and money invested (dashed) from the daily snapshots.
import { h, setChildren } from '../ui/dom.js';
import { screenHeader, headerButton, heroCard, card, sectionHeader, listGroup, listRow, emptyState, footnote } from '../ui/components.js';
import { formatMoney, formatMoneyCompact } from '../money.js';
import { lineChart } from '../ui/charts.js';
import { niceRange } from '../budget-charts.js';
import { toISODate } from '../dates.js';
import { formatDay } from '../format.js';
import { RANGES, rangePoints, loadSnapshots, saveTodaySnapshot } from '../snapshots.js';
import { formatShares, portfolio, loadHoldings, loadTrades, loadPrices } from '../investments.js';
import { liveTickers, pricesAsOf, todaysChange, isUnknown, refreshPrices, currentRefresh, priceStatus } from '../prices.js';
import { loadAccounts } from '../accounts.js';
import { pullToRefresh } from '../ui/pull-refresh.js';
import { gainText, timeText, PRICE_MESSAGES } from './investment-format.js';
import { openHoldingSheet } from './holding.js';

let cache = { holdings: [], accounts: [] };
let navigateTo = null;
let range = '1M';

const whole = { cents: false };

/** The growth chart for the hero ({ chart, hasChart }), or a short note while there are too few days. */
function growthChart(snapshots, p, today) {
  // Today's point is always the figures on screen now.
  const current = { date: today, portfolioCents: p.valueCents, investedCents: p.costBasisCents };
  const all = [...snapshots.filter((s) => s.date < today), current];
  const points = rangePoints(all, range, today);
  if (points.length < 2) {
    return {
      hasChart: all.length >= 2, // other ranges may have enough days
      chart: h('p', { class: 'hero-chart-note' }, all.length < 2
        ? 'Your growth chart starts today and adds a point each day you open the app.'
        : 'Not enough days in this range yet.'),
    };
  }
  const values = points.flatMap((s) => [s.portfolioCents, s.investedCents]);
  const axis = niceRange(Math.min(...values), Math.max(...values));
  const first = points[0];
  const last = points.at(-1);
  return { hasChart: true, chart: [
    lineChart({
      variant: 'hero',
      label: `Portfolio value and money invested, ${formatDay(first.date)} to ${formatDay(last.date)}: value ${formatMoney(first.portfolioCents, whole)} to ${formatMoney(last.portfolioCents, whole)}, invested ${formatMoney(first.investedCents, whole)} to ${formatMoney(last.investedCents, whole)}.`,
      min: axis.minCents,
      max: axis.maxCents,
      topLabel: formatMoneyCompact(axis.maxCents),
      bottomLabel: formatMoneyCompact(axis.minCents),
      compare: true,
      legend: [{ name: 'Value' }, { name: 'Invested', dashed: true }],
      points: points.map((s) => ({
        x: s.x,
        value: s.portfolioCents,
        compare: s.investedCents,
        label: formatDay(s.date),
        valueText: `${formatMoney(s.portfolioCents, whole)} value · ${formatMoney(s.investedCents, whole)} invested`,
      })),
    }),
    // The same figures as a table, for screen readers.
    h('table', { class: 'visually-hidden' },
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Date'), h('th', { scope: 'col' }, 'Value'), h('th', { scope: 'col' }, 'Invested'))),
      h('tbody', {}, points.map((s) => h('tr', {}, h('th', { scope: 'row' }, formatDay(s.date)), h('td', {}, formatMoney(s.portfolioCents)), h('td', {}, formatMoney(s.investedCents)))))),
  ] };
}

function holdingRow(row, priceCache) {
  const { holding, position, price, valueCents } = row;
  const g = gainText(row.gainCents, row.percent, { compact: true });
  const closed = position.sharesMicro === 0;
  const unknown = holding.priceSource === 'live' && !closed && isUnknown(priceCache.get(holding.ticker.toUpperCase()));
  let subtitle = `${formatShares(position.sharesMicro)} × ${price ? formatMoney(price.priceCents) : '—'}`;
  if (closed) subtitle = 'Sold';
  else if (unknown) subtitle = 'Not recognised';
  return listRow({
    iconName: 'trending-up',
    color: holding.priceSource === 'manual' ? 'teal' : 'indigo',
    title: holding.ticker,
    subtitle,
    amount: closed ? formatMoney(position.realizedCents, { sign: 'exceptZero' }) : formatMoney(valueCents),
    amountSub: closed ? 'Realized' : g.text,
    amountSubTone: closed ? 'muted' : g.tone,
    onClick: () => navigateTo(`holding/${encodeURIComponent(holding.id)}`),
  });
}

function totalBlock(label, value, ...subs) {
  return h('div', { class: 'account-total' },
    h('p', { class: 'card-label' }, label),
    h('p', { class: 'account-total-value num' }, value),
    subs.filter(Boolean).map((text) => h('p', { class: 'card-sub num' }, text)));
}

/** The line under the hero: when the prices are from, and why if they're old. */
function statusText(tickers, priceCache, updating) {
  if (!tickers.length) return null;
  if (updating) return 'Updating prices…';
  const asOf = pricesAsOf(tickers, priceCache);
  const missing = tickers.some((t) => priceCache.get(t)?.priceCents == null);
  const parts = [];
  if (asOf) parts.push(`Prices as of ${timeText(asOf)}.`);
  if (missing) parts.push(asOf ? 'Some holdings use their last trade price.' : 'Valued at last trade prices.');
  const message = PRICE_MESSAGES[priceStatus.status];
  if (message) parts.push(message);
  return parts.join(' ') || null;
}

async function draw(view) {
  const [holdings, trades, prices, accounts, snapshots] = await Promise.all([loadHoldings(), loadTrades(), loadPrices(), loadAccounts(), loadSnapshots()]);
  if (!view.isConnected) return;
  cache = { holdings, accounts };
  const priceCache = new Map(prices.map((x) => [x.ticker, x]));
  const p = portfolio(holdings, trades, priceCache);
  const sorted = [...p.holdings].sort((a, b) => (a.holding.sortOrder ?? 0) - (b.holding.sortOrder ?? 0) || b.valueCents - a.valueCents);
  const open = sorted.filter((r) => r.position.sharesMicro > 0);
  const closed = sorted.filter((r) => r.position.sharesMicro === 0);
  const tickers = liveTickers(holdings, trades);
  const updating = currentRefresh() !== null;
  const today = todaysChange(p.holdings);
  const todayText = today ? gainText(today.changeCents, today.percent) : null;
  const status = statusText(tickers, priceCache, updating);
  const growth = holdings.length ? growthChart(snapshots, p, toISODate()) : null;

  const refresh = () => {
    if (currentRefresh()) return;
    refreshPrices({ force: true }).then(() => saveTodaySnapshot());
    draw(view); // shows "Updating prices…", then the result
  };

  setChildren(view,
    tickers.length ? pullToRefresh(refresh) : null,
    screenHeader({
      title: 'Investments',
      actions: tickers.length ? [headerButton({ iconName: 'refresh-cw', label: updating ? 'Updating prices' : 'Refresh prices', onClick: refresh })] : [],
    }),
    heroCard({
      label: 'Portfolio value',
      value: formatMoney(p.valueCents),
      chip: todayText ? `${todayText.text} today` : null,
      chart: growth?.chart ?? null,
      ranges: growth?.hasChart ? { options: RANGES, selected: range, onSelect: (r) => { range = r; draw(view); } } : null,
    }),
    status ? footnote(status, { class: 'footnote price-status', 'aria-live': 'polite' }) : null,
    holdings.length ? card(h('div', { class: 'account-totals' },
      totalBlock('Invested', formatMoney(p.costBasisCents, { cents: false })),
      totalBlock('Gain / loss', formatMoney(p.gainCents, { cents: false, sign: 'exceptZero' }),
        p.percent != null ? `${p.gainCents >= 0 ? '▲' : '▼'} ${Math.abs(p.percent).toFixed(1)}%` : null,
        p.realizedCents ? `Realized ${formatMoney(p.realizedCents, { cents: false, sign: 'exceptZero' })}` : null))) : null,
    holdings.length ? null : emptyState({ title: 'No holdings yet', text: 'Tap + to add a stock, fund or other investment with its first buy.' }),
    open.length ? [sectionHeader('Holdings'), listGroup(open.map((r) => holdingRow(r, priceCache)))] : null,
    closed.length ? [sectionHeader('Sold'), listGroup(closed.map((r) => holdingRow(r, priceCache)))] : null,
    holdings.length ? footnote('Cost basis and gains use the average cost method. For tracking only, not tax reporting.') : null,
  );
  view.querySelector('.header-button')?.classList.toggle('is-busy', updating);

  // An update already running (app just opened): show its result when it's done.
  if (updating) {
    await currentRefresh();
    if (view.isConnected) draw(view);
  }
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
