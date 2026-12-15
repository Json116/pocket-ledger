// Date helpers. Dates are stored as "YYYY-MM-DD" strings in the phone's local time.

/** A Date as "YYYY-MM-DD" in local time (default: today). */
export function toISODate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** True for a real calendar date written as "YYYY-MM-DD". */
export function isISODate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

/** "YYYY-MM-DD" to a local Date at midnight. */
export function fromISODate(value) {
  if (!isISODate(value)) throw new TypeError(`Not a YYYY-MM-DD date: ${value}`);
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** "YYYY-MM" month key of a "YYYY-MM-DD" date. */
export function monthKey(isoDate) {
  return isoDate.slice(0, 7);
}

/** The month key `offset` months from `key` ("2026-12", -1 -> "2026-11"). */
export function addMonths(key, offset) {
  const [y, m] = key.split('-').map(Number);
  const date = new Date(y, m - 1 + offset, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/** "YYYY-MM-DD" for a day within a month key, clamped to the month's last day. */
export function dayInMonth(key, day) {
  const [y, m] = key.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return `${key}-${String(Math.min(day, last)).padStart(2, '0')}`;
}

/** "2026-12" -> "Dec 2026" (month switcher). */
export function formatMonthShort(key) {
  const [y, m] = key.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' }).format(new Date(y, m - 1, 1));
}

/** "2026-12" -> "December" ("Spent in December"). */
export function formatMonthName(key) {
  const [y, m] = key.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', { month: 'long' }).format(new Date(y, m - 1, 1));
}

/** Whole days from one "YYYY-MM-DD" to another (positive when `to` is later). */
export function daysBetween(from, to) {
  const a = fromISODate(from);
  const b = fromISODate(to);
  // Round, because a daylight-saving change makes a day 23 or 25 hours long.
  return Math.round((b - a) / 86400000);
}

/** "2026-12-03" -> "Dec 3, 2026". */
export function formatDateLong(isoDate) {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(fromISODate(isoDate));
}

/** "YYYY-MM-DD" plus a number of days (negative goes back). */
export function addDays(isoDate, days) {
  const date = fromISODate(isoDate);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

/** Day of the month (1-31) of a "YYYY-MM-DD" date. */
export function dayOfMonth(isoDate) {
  return Number(isoDate.slice(8, 10));
}
