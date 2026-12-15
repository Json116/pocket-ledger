// Overview (home tab): net worth with its change since last month and its chart from
// the daily snapshots, at most one banner (backup due, budget nearly used, stale
// balances), then the four largest accounts.
import { h, icon, setChildren } from '../ui/dom.js';
import { screenHeader, headerButton, heroCard, sectionHeader, listGroup, listRow, emptyState } from '../ui/components.js';
import { lineChart } from '../ui/charts.js';
import { formatMoney, formatMoneyCompact } from '../money.js';
import { toISODate, monthKey, formatMonthShort, formatMonthName } from '../dates.js';
import { formatDay } from '../format.js';
import { niceRange } from '../budget-charts.js';
import { ACCOUNT_TYPES } from '../accounts.js';
import { loadSettings } from '../settings-store.js';
import { count } from '../db.js';
import { STORES } from '../schema.js';
import { reminderText } from '../backup.js';
import { exportBackup } from '../backup-actions.js';
import { loadMonthTransactions } from '../transactions.js';
import { loadCategories } from '../categories.js';
import { budgetGrid } from '../budgets.js';
import { todaysChange, currentRefresh } from '../prices.js';
import { RANGES, rangePoints, loadSnapshots, loadPosition } from '../snapshots.js';
import { changeSince, topAccounts, homeEquity, staleCount, pickBanner } from '../overview.js';
import { balanceText } from './account.js';
import { gainText } from './investment-format.js';

let range = '1M';
const whole = { cents: false };

/** The net worth chart for the hero ({ chart, hasChart }), or a note while there are too few days. */
function netWorthChart(snapshots, netWorthCents, today) {
  const all = [...snapshots.filter((s) => s.date < today), { date: today, netWorthCents }];
  const points = rangePoints(all, range, today);
  if (points.length < 2) {
    return {
      hasChart: all.length >= 2,
      chart: h('p', { class: 'hero-chart-note' }, all.length < 2
        ? 'Your net worth chart starts today and adds a point each day you open the app.'
        : 'Not enough days in this range yet.'),
    };
  }
  const values = points.map((s) => s.netWorthCents);
  const axis = niceRange(Math.min(...values), Math.max(...values));
  const first = points[0];
  const last = points.at(-1);
  return { hasChart: true, chart: [
    lineChart({
      variant: 'hero',
      label: `Net worth, ${formatDay(first.date)} to ${formatDay(last.date)}: ${formatMoney(first.netWorthCents, whole)} to ${formatMoney(last.netWorthCents, whole)}.`,
      min: axis.minCents,
      max: axis.maxCents,
      topLabel: formatMoneyCompact(axis.maxCents),
      bottomLabel: formatMoneyCompact(axis.minCents),
      points: points.map((s) => ({ x: s.x, value: s.netWorthCents, label: formatDay(s.date), valueText: formatMoney(s.netWorthCents, whole) })),
    }),
    // The same figures as a table, for screen readers.
    h('table', { class: 'visually-hidden' },
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Date'), h('th', { scope: 'col' }, 'Net worth'))),
      h('tbody', {}, points.map((s) => h('tr', {}, h('th', { scope: 'row' }, formatDay(s.date)), h('td', {}, formatMoney(s.netWorthCents)))))),
  ] };
}

/** One row of the largest accounts. rowsFor(accountId): its holdings' portfolio rows. */
function accountRow(entry, summaries, rowsFor, navigate) {
  if (entry.investments) {
    const today = todaysChange(entry.holdings);
    const count = entry.holdings.filter((r) => r.position.sharesMicro > 0).length;
    const t = today ? gainText(today.changeCents, today.percent, { compact: true }) : null;
    return listRow({
      iconName: 'trending-up', color: 'indigo', title: 'Investments',
      subtitle: `${count} holding${count === 1 ? '' : 's'}`,
      amount: formatMoney(entry.balanceCents),
      amountSub: t ? `${t.text} today` : null, amountSubTone: t?.tone,
      onClick: () => navigate('investments'),
    });
  }
  const { account, balanceCents, date, staleDays, mortgage, holdings } = entry;
  const type = ACCOUNT_TYPES[account.type];
  let amountSub = date ? (staleDays ? `${staleDays} days ago` : formatDay(date)) : 'No balance';
  let tone = date && !staleDays ? 'muted' : 'warning';
  let subtitle = type.label;
  if (holdings) {
    // An account whose balance is its holdings (like a brokerage account): today's change.
    const today = todaysChange(rowsFor(account.id));
    const t = today ? gainText(today.changeCents, today.percent, { compact: true }) : null;
    amountSub = t ? `${t.text} today` : `${holdings.count} holding${holdings.count === 1 ? '' : 's'}`;
    tone = t ? t.tone : 'muted';
  } else if (mortgage) {
    const { payoffDate, paidOffPercent } = mortgage.summary;
    amountSub = payoffDate ? `Payoff ${formatMonthShort(monthKey(payoffDate))}` : 'Check details';
    tone = payoffDate ? 'muted' : 'warning';
    subtitle = `${type.label} · ${Math.floor(paidOffPercent)}% paid off`;
  } else if (account.type === 'property') {
    const equity = homeEquity(entry, summaries);
    if (equity != null && !staleDays) {
      amountSub = `Equity ${formatMoney(equity, whole)}`;
      tone = 'muted';
    }
  }
  return listRow({
    iconName: type.icon, color: type.color, title: account.name, subtitle,
    amount: balanceText(account, balanceCents), amountSub, amountSubTone: tone,
    onClick: () => navigate(`account/${encodeURIComponent(account.id)}`),
  });
}

function bannerElement(banner, { navigate, refresh }) {
  if (!banner) return null;
  const onClick = {
    backup: async () => {
      try {
        await exportBackup();
        refresh();
      } catch (error) {
        console.error(error);
      }
    },
    budget: () => navigate('budget'),
    stale: () => navigate('accounts'),
  }[banner.kind];
  return h('button', { class: 'banner', type: 'button', onClick }, h('span', { class: 'banner-text' }, banner.text), icon('chevron-right'));
}

async function draw(view, ctx) {
  const today = toISODate();
  const month = monthKey(today);
  const [position, snapshots, settings, monthTransactions, categories, transactionCount] = await Promise.all([
    loadPosition(today), loadSnapshots(), loadSettings(), loadMonthTransactions(month), loadCategories(), count(STORES.transactions),
  ]);
  if (!view.isConnected) return;
  const { accounts, holdings, summaries, portfolio: p, worth } = position;
  const hasData = accounts.length > 0 || holdings.length > 0;
  const activeIds = new Set(summaries.filter((s) => !s.account.archived).map((s) => s.account.id));
  const looseRows = p.holdings.filter((r) => !activeIds.has(r.holding.accountId));
  const rowsFor = (accountId) => p.holdings.filter((r) => r.holding.accountId === accountId);

  const change = hasData ? changeSince(snapshots, worth.netWorthCents, today) : null;
  const changeText = change ? gainText(change.changeCents, null, { compact: true }) : null;
  const growth = hasData ? netWorthChart(snapshots, worth.netWorthCents, today) : null;
  const banner = pickBanner({
    backupText: reminderText(settings.lastExportDate, today, hasData || transactionCount > 0),
    budget: budgetGrid(categories, monthTransactions).status,
    monthName: formatMonthName(month),
    stale: staleCount(summaries),
  });
  const top = topAccounts(summaries, looseRows);

  setChildren(view,
    screenHeader({
      title: 'Overview',
      actions: [headerButton({ iconName: 'settings', label: 'Settings', onClick: () => ctx.navigate('settings') })],
    }),
    heroCard({
      label: 'Net worth',
      value: formatMoney(worth.netWorthCents),
      chip: change ? `${changeText.text} since ${formatDay(change.sinceDate)}` : null,
      chart: growth?.chart ?? null,
      ranges: growth?.hasChart ? { options: RANGES, selected: range, onSelect: (r) => { range = r; draw(view, ctx); } } : null,
    }),
    bannerElement(banner, ctx),
    sectionHeader('Accounts', { text: 'See all', onClick: () => ctx.navigate('accounts') }),
    top.length
      ? listGroup(top.map((entry) => accountRow(entry, summaries, rowsFor, ctx.navigate)))
      : emptyState({ title: 'No accounts yet', text: 'Add savings, your mortgage and other accounts in the Accounts tab.' }),
  );

  // Prices updating (the app just opened): show the new figures when they arrive.
  const pending = currentRefresh();
  if (pending) {
    await pending;
    if (view.isConnected) draw(view, ctx);
  }
}

export default {
  async render(view, ctx) {
    await draw(view, ctx);
  },
};
