// Shared wording for investments: gains with sign and arrow, price "as of" lines.
import { formatMoney } from '../money.js';
import { formatDateLong, toISODate } from '../dates.js';
import { formatDay } from '../format.js';

/**
 * "▲ +$412.20 · 12.3%" with a tone; never colour alone (sign and arrow too).
 * compact: whole dollars, for list rows ("▲ +$412 · 12.3%").
 */
export function gainText(gainCents, percent, { compact = false } = {}) {
  const pct = percent == null ? '' : ` · ${Math.abs(percent).toFixed(1)}%`;
  const money = (c, o = {}) => formatMoney(c, compact ? { ...o, cents: false } : o);
  if (gainCents === 0) return { text: `${money(0)}${pct}`, tone: 'muted' };
  return {
    text: `${gainCents > 0 ? '▲' : '▼'} ${money(gainCents, { sign: 'always' })}${pct}`,
    tone: gainCents > 0 ? 'positive' : 'negative',
  };
}

const timeFormat = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });

/** "3:42 PM, Dec 15" for a fetch time (ISO string). */
export function timeText(iso) {
  const at = new Date(iso);
  return `${timeFormat.format(at)}, ${formatDay(toISODate(at))}`;
}

/** Where a price comes from, for the holding screen. */
export function priceSourceText(price) {
  if (!price) return 'No price yet';
  if (price.source === 'manual') return `Price as of ${formatDateLong(price.date)}`;
  if (price.source === 'trade') return `Last trade price, ${formatDateLong(price.date)}`;
  return `Price as of ${timeText(price.fetchedAt)}`;
}

/** A short, calm line about the last price update (null when there's nothing to say). */
export const PRICE_MESSAGES = {
  'no-key': 'Add a free Finnhub API key in Settings for live prices.',
  offline: 'You’re offline, so these are the last prices.',
  'bad-key': 'Finnhub didn’t accept the API key. Check it in Settings.',
  'rate-limited': 'Finnhub asked for a pause. Try again in a minute.',
  error: 'Prices couldn’t be updated just now. These are the last ones.',
};
