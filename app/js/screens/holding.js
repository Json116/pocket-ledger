// One holding (#/holding/<id>): value, shares, average cost, gains, its trades, and
// the sheets to add or edit a holding, a trade, or a manual price.
import { h, setChildren } from '../ui/dom.js';
import {
  screenHeader, headerButton, sectionHeader, card, listGroup, listRow, chip, chipRow, footnote, emptyState,
  formError, fieldRow, fieldBlock, textInput, amountInput, dateInput, selectInput, segmented, button,
} from '../ui/components.js';
import { openSheet } from '../ui/sheet.js';
import { formatMoney, parseMoney, centsToDecimalString } from '../money.js';
import { toISODate, formatDateLong } from '../dates.js';
import { routeParam } from '../route.js';
import { loadAccounts } from '../accounts.js';
import {
  TRADE_LABELS, SYMBOL_MAX, HOLDING_ACCOUNT_TYPES, portfolio, position, formatShares, sharesText,
  parseShares, parseRatio, validateHolding, validateTrade, loadHoldings, loadHoldingTrades, loadPrices,
  saveHolding, saveTrade, deleteTrade, deleteHolding, sortTrades, sharesValue,
} from '../investments.js';
import { newId } from '../records.js';
import { gainText, priceSourceText, PRICE_MESSAGES } from './investment-format.js';
import { todaysChange, isUnknown, refreshPrices, currentRefresh, priceStatus } from '../prices.js';
import { loadSettings } from '../settings-store.js';

const sharesInput = (props) => textInput({ inputmode: 'decimal', class: 'field-control field-amount num', placeholder: '0', ...props });

function fail(error, message, field) {
  error.textContent = message;
  error.hidden = false;
  field?.focus();
  return false;
}

/** Accounts a holding can belong to: retirement and other assets (not archived, plus `keepId`). */
function accountOptions(accounts, keepId) {
  return accounts.filter((a) => HOLDING_ACCOUNT_TYPES.includes(a.type) && (!a.archived || a.id === keepId));
}

async function draw(view, id, navigate) {
  const [holdings, trades, prices, accounts] = await Promise.all([loadHoldings(), loadHoldingTrades(id), loadPrices(), loadAccounts()]);
  if (!view.isConnected) return;
  const back = headerButton({ iconName: 'chevron-left', label: 'Back to Investments', onClick: () => navigate('investments') });
  const holding = holdings.find((x) => x.id === id);
  if (!holding) {
    setChildren(view, screenHeader({ title: 'Holding', leading: back }), emptyState({ title: 'Holding not found', text: 'It may have been deleted.' }));
    return;
  }
  const refresh = () => draw(view, id, navigate);
  const priceCache = new Map(prices.map((p) => [p.ticker, p]));
  const [row] = portfolio([holding], trades, priceCache).holdings;
  const live = holding.priceSource === 'live';
  const unknown = live && isUnknown(priceCache.get(holding.ticker.toUpperCase()));
  const today = todaysChange([row]);
  const todayText = today ? gainText(today.changeCents, today.percent) : null;
  const hasKey = live && Boolean((await loadSettings()).finnhubApiKey);
  if (!view.isConnected) return;
  const { position: pos, price } = row;
  const account = accounts.find((a) => a.id === holding.accountId);
  const g = gainText(row.gainCents, row.percent);
  const closed = pos.sharesMicro === 0;

  setChildren(view,
    screenHeader({
      title: holding.ticker,
      leading: back,
      actions: [headerButton({ iconName: 'pencil', label: 'Edit holding', onClick: () => openHoldingSheet(holding, { accounts, holdings, onSaved: refresh, onDeleted: () => navigate('investments') }) })],
    }),
    card(
      h('p', { class: 'card-label' }, 'Value'),
      h('p', { class: 'summary-value num' }, formatMoney(row.valueCents)),
      h('p', { class: 'card-sub num' }, closed ? 'All shares sold' : `${sharesText(pos.sharesMicro)} × ${price ? formatMoney(price.priceCents) : '—'}`),
      closed ? null : h('p', { class: ['card-sub', 'num', `tone-${g.tone}`] }, `${g.text} ${row.gainCents < 0 ? 'loss' : 'gain'}`),
      todayText && !closed ? h('p', { class: ['card-sub', 'num', `tone-${todayText.tone}`] }, `${todayText.text} today`) : null,
      chipRow(
        unknown ? chip('Ticker not recognised', 'warning') : null,
        chip(priceSourceText(price), price?.source === 'trade' && !closed ? 'warning' : 'neutral'),
        account ? chip(`In ${account.name}`) : null,
      ),
    ),
    holding.priceSource === 'manual'
      ? button('Update price', { onClick: () => openPriceSheet(holding, { onSaved: refresh }) })
      : null,
    closed ? null : priceNote({ unknown, price, hasKey, live, ticker: holding.ticker }),
    listGroup(
      row.averageCostCents != null ? listRow({ title: 'Average cost', subtitle: 'Per share', amount: formatMoney(row.averageCostCents) }) : null,
      listRow({ title: 'Cost basis', subtitle: 'What the shares you hold cost', amount: formatMoney(row.costBasisCents) }),
      pos.realizedCents || trades.some((t) => t.type === 'sell') ? listRow({ title: 'Realized gain', subtitle: 'From sales', amount: formatMoney(pos.realizedCents, { sign: 'exceptZero' }) }) : null,
    ),
    sectionHeader('Trades', { text: 'Add', onClick: () => openTradeSheet(holding, trades, null, { onSaved: refresh }) }),
    trades.length ? listGroup(sortTrades(trades).reverse().map((t) => tradeRow(t, () => openTradeSheet(holding, trades, t, { onSaved: refresh })))) : emptyState({ title: 'No trades', text: 'Tap Add to record a buy.' }),
    footnote('Average cost method. For tracking only, not tax reporting.'),
  );

  // A price update in progress (e.g. this holding was just added): show its result.
  const pending = live ? currentRefresh() : null;
  if (pending) {
    await pending;
    if (view.isConnected) draw(view, id, navigate);
  }
}

/** Why a live holding isn't on a live price, calmly. */
function priceNote({ unknown, price, hasKey, live, ticker }) {
  if (!live) return null;
  if (unknown) return footnote(`Finnhub doesn’t recognise “${ticker}”. Check the symbol (tap the pencil), or switch it to a manual price. Until then it uses its last price.`);
  if (price?.source !== 'trade') return null;
  if (!hasKey) return footnote('Valued at its last trade’s price. Add a free Finnhub API key in Settings for live prices.');
  return footnote(`Valued at its last trade’s price until a live price arrives. ${PRICE_MESSAGES[priceStatus.status] ?? ''}`.trim());
}

function tradeRow(t, onClick) {
  if (t.type === 'split') {
    return listRow({ title: 'Split', subtitle: formatDateLong(t.date), amount: `${t.ratioTo}:${t.ratioFrom}`, amountSub: `${t.ratioTo} for ${t.ratioFrom}`, onClick });
  }
  const gross = sharesValue(t.sharesMicro, t.priceCents);
  const fees = t.feesCents ?? 0;
  const total = t.type === 'sell' ? gross - fees : gross + fees;
  return listRow({
    title: TRADE_LABELS[t.type],
    subtitle: `${formatDateLong(t.date)}${fees ? ` · fees ${formatMoney(fees)}` : ''}`,
    amount: formatMoney(total),
    amountSub: `${formatShares(t.sharesMicro)} @ ${formatMoney(t.priceCents)}`,
    onClick,
  });
}

/**
 * Add (existing null) or edit a holding. Adding also records its first buy.
 * accounts: all accounts; holdings: all holdings (duplicate check).
 */
export function openHoldingSheet(existing, { accounts, holdings, onSaved, onDeleted }) {
  const today = toISODate();
  const state = { source: existing?.priceSource ?? 'live' };
  const ticker = textInput({ name: 'ticker', maxlength: SYMBOL_MAX, autocapitalize: 'characters', value: existing?.ticker ?? null });
  const tickerRow = fieldRow('Ticker', ticker);
  const choices = accountOptions(accounts, existing?.accountId);
  const account = choices.length ? selectInput([{ value: '', label: 'None' }, ...choices.map((a) => ({ value: a.id, label: a.name }))], { name: 'account', value: existing?.accountId ?? '' }) : null;
  const date = dateInput({ name: 'date', value: today, max: today });
  const shares = sharesInput({ name: 'shares' });
  const price = amountInput({ name: 'price' });
  const fees = amountInput({ name: 'fees', placeholder: 'Optional' });
  const error = formError();
  const hint = footnote('');

  const sync = () => {
    const live = state.source === 'live';
    tickerRow.querySelector('label').textContent = live ? 'Ticker' : 'Name';
    ticker.placeholder = live ? 'e.g. VTI' : 'e.g. Target Date 2055';
    ticker.setAttribute('autocapitalize', live ? 'characters' : 'words');
    hint.textContent = live
      ? 'Live prices (a later update) need a ticker the price service knows. Only the ticker is ever sent.'
      : 'For funds, crypto or 401(k) options without a ticker: you type in the price and its date.';
  };
  const source = segmented({
    label: 'Price',
    options: [{ value: 'live', label: 'Live price' }, { value: 'manual', label: 'Manual price' }],
    selected: state.source,
    onChange: (value) => { state.source = value; sync(); },
  });
  sync();

  const body = [
    listGroup(fieldBlock('Price', source)),
    hint,
    listGroup(tickerRow, account ? fieldRow('Account', account) : null),
    account ? footnote('An account’s balance comes from the holdings in it.') : null,
  ];
  if (!existing) {
    body.push(sectionHeader('First buy'), listGroup(fieldRow('Date', date), fieldRow('Shares', shares), fieldRow('Price per share', price), fieldRow('Fees', fees)));
  }
  body.push(error);

  openSheet({
    title: existing ? 'Edit holding' : 'Add holding',
    focus: existing ? null : ticker,
    body,
    onSave: async () => {
      const symbol = state.source === 'live' ? ticker.value.trim().toUpperCase() : ticker.value.trim();
      const record = {
        ...(existing ?? { sortOrder: 0, archived: false }),
        ticker: symbol,
        priceSource: state.source,
        accountId: account?.value || null,
      };
      const problem = validateHolding(record, holdings.filter((x) => x.id !== existing?.id));
      if (problem) return fail(error, problem.message, ticker);
      let first = null;
      if (!existing) {
        first = {
          id: newId(), type: 'buy', date: date.value, sharesMicro: parseShares(shares.value),
          priceCents: parseMoney(price.value), feesCents: fees.value.trim() ? parseMoney(fees.value) : 0,
        };
        const tradeProblem = validateTrade(first, [], today);
        if (tradeProblem) return fail(error, tradeProblem.message, ({ date, shares, price, fees })[tradeProblem.field]);
      }
      // A manual price starts as the price paid (first buy, or the last trade) until updated.
      if (record.priceSource === 'manual' && record.manualPriceCents == null) {
        const last = first ?? position(await loadHoldingTrades(existing.id)).lastTrade;
        if (last) Object.assign(record, { manualPriceCents: last.priceCents, manualPriceDate: last.date });
      }
      const saved = await saveHolding(record, first);
      // Price a new or renamed live ticker straight away (in the background).
      if (saved.priceSource === 'live' && saved.ticker !== existing?.ticker) {
        refreshPrices({ tickers: [saved.ticker] }); // the holding screen shows the result when it's in
      }
      await onSaved?.(saved);
      return true;
    },
    deleteLabel: 'Delete holding',
    deleteMessage: existing ? `Delete ${existing.ticker} and all its trades? This can’t be undone.` : null,
    onDelete: existing ? async () => {
      await deleteHolding(existing.id);
      await onDeleted?.();
    } : null,
  });
}

/** Add (existing null) or edit a trade. trades: all the holding's trades. */
export function openTradeSheet(holding, trades, existing, { onSaved }) {
  const today = toISODate();
  const state = { type: existing?.type ?? 'buy' };
  const date = dateInput({ name: 'date', value: existing?.date ?? today, max: today });
  const shares = sharesInput({ name: 'shares', value: existing?.sharesMicro ? formatShares(existing.sharesMicro).replace(/,/g, '') : null });
  const price = amountInput({ name: 'price', value: existing?.priceCents ? centsToDecimalString(existing.priceCents) : null });
  const fees = amountInput({ name: 'fees', placeholder: 'Optional', value: existing?.feesCents ? centsToDecimalString(existing.feesCents) : null });
  const ratio = textInput({ name: 'ratio', placeholder: '2:1', value: existing?.type === 'split' ? `${existing.ratioTo}:${existing.ratioFrom}` : null });
  const rows = { shares: fieldRow('Shares', shares), price: fieldRow('Price per share', price), fees: fieldRow('Fees', fees), ratio: fieldRow('Split', ratio) };
  const hint = footnote('');
  const error = formError();
  const others = trades.filter((t) => t.id !== existing?.id);

  const sync = () => {
    const split = state.type === 'split';
    rows.shares.hidden = split;
    rows.price.hidden = split;
    rows.fees.hidden = split || state.type === 'dividend';
    rows.ratio.hidden = !split;
    hint.textContent = {
      buy: 'Shares bought and the price paid for each.',
      sell: 'Shares sold and the price for each. The gain is worked out with the average cost.',
      dividend: 'A dividend paid as new shares: how many, and the price they were bought at.',
      split: 'New shares for each old one: 2:1 doubles your shares, 1:10 is a reverse split.',
    }[state.type];
  };
  const type = segmented({
    label: 'Kind of trade',
    options: [{ value: 'buy', label: 'Buy' }, { value: 'sell', label: 'Sell' }, { value: 'dividend', label: 'Reinvest' }, { value: 'split', label: 'Split' }],
    selected: state.type,
    onChange: (value) => { state.type = value; sync(); },
  });
  sync();

  openSheet({
    title: existing ? 'Edit trade' : `Add trade · ${holding.ticker}`,
    body: [
      listGroup(fieldBlock('Kind', type)),
      listGroup(fieldRow('Date', date), rows.shares, rows.price, rows.fees, rows.ratio),
      hint,
      error,
    ],
    onSave: async () => {
      const base = { ...(existing ?? { id: newId(), holdingId: holding.id }), type: state.type, date: date.value };
      let record;
      if (state.type === 'split') {
        const r = parseRatio(ratio.value);
        record = { ...base, ratioTo: r?.to, ratioFrom: r?.from, sharesMicro: undefined, priceCents: undefined, feesCents: undefined };
      } else {
        record = {
          ...base, ratioTo: undefined, ratioFrom: undefined,
          sharesMicro: parseShares(shares.value), priceCents: parseMoney(price.value),
          feesCents: state.type !== 'dividend' && fees.value.trim() ? parseMoney(fees.value) : 0,
        };
      }
      const problem = validateTrade(record, others, today);
      if (problem) return fail(error, problem.message, ({ date, shares, price, fees, ratio })[problem.field]);
      await saveTrade(JSON.parse(JSON.stringify(record))); // drops the undefined fields
      await onSaved?.();
      return true;
    },
    deleteLabel: 'Delete trade',
    deleteMessage: 'Delete this trade? This can’t be undone.',
    onDelete: existing ? async () => {
      const problem = position(others).problem;
      if (problem) return fail(error, `Without this trade, the sale on ${formatDateLong(problem.date)} would sell more shares than you had. Change or delete that sale first.`);
      await deleteTrade(existing.id);
      await onSaved?.();
      return true;
    } : null,
  });
}

/** Update a manual holding's price and the date it applies to. */
export function openPriceSheet(holding, { onSaved }) {
  const today = toISODate();
  const price = amountInput({ name: 'price', placeholder: holding.manualPriceCents ? centsToDecimalString(holding.manualPriceCents) : '0.00' });
  const date = dateInput({ name: 'date', value: today, max: today });
  const error = formError();
  openSheet({
    title: `Price · ${holding.ticker}`,
    focus: price,
    body: [
      listGroup(fieldRow('Price per share', price), fieldRow('As of', date)),
      footnote('From your statement or the fund’s page. The value uses it until you update it again.'),
      error,
    ],
    onSave: async () => {
      const record = { ...holding, manualPriceCents: parseMoney(price.value), manualPriceDate: date.value };
      const problem = validateHolding(record, []);
      if (problem) return fail(error, problem.message, ({ price, priceDate: date })[problem.field] ?? price);
      await saveHolding(record);
      await onSaved?.();
      return true;
    },
  });
}

export const holdingScreen = {
  async render(view, { navigate }) {
    await draw(view, routeParam(window.location.hash), navigate);
  },
};

