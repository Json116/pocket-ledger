// Display formatting shared by screens.
import { formatMoney } from './money.js';
import { fromISODate, daysBetween } from './dates.js';

const dayFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const weekdayFormat = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

/** "Dec 14" */
export function formatDay(isoDate) {
  return dayFormat.format(fromISODate(isoDate));
}

/** "Fri, Dec 19" */
export function formatWeekday(isoDate) {
  return weekdayFormat.format(fromISODate(isoDate));
}

/** "Today", "Tomorrow", "In 4 days" (for dates from today on). */
export function formatDaysAway(isoDate, today) {
  const days = daysBetween(today, isoDate);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return `In ${days} days`;
}

/** Amount as shown in a row: spending "−$12.50", income "+$12.50", saving or card payment "$12.50". */
export function rowAmount(cents, kind) {
  if (kind === 'income') return formatMoney(cents, { sign: 'always' });
  if (kind === 'saving' || kind === 'transfer') return formatMoney(cents);
  return formatMoney(-cents);
}
