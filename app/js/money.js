// Money helpers. All money is stored as integer cents: never use floating-point
// arithmetic on money. Conversion to and from text goes through strings.
// Assumes a currency with 2 decimal places (USD).

export const LOCALE = 'en-US';
export const DEFAULT_CURRENCY = 'USD';
const MINUS = '−'; // "−": negative amounts show a real minus sign, never brackets

/** True if value is a whole number of cents that is safe to add up. */
export function isCents(value) {
  return Number.isSafeInteger(value);
}

/** Throws unless value is valid cents. Returns it, for use in expressions. */
export function assertCents(value, what = 'amount') {
  if (!isCents(value)) throw new TypeError(`${what} must be a whole number of cents, got ${value}`);
  return value;
}

/**
 * Parses text typed by the user ("12", "12.5", "1,234.56", "$7.00") to cents.
 * Returns null if it isn't a valid amount (letters, more than 2 decimals, empty).
 * Negative amounts ("-5", "−5") only when allowNegative is set.
 */
export function parseMoney(input, { allowNegative = false } = {}) {
  if (typeof input !== 'string') return null;
  let s = input.replace(/[\s,$]/g, '');
  let negative = false;
  if (s.startsWith('-') || s.startsWith(MINUS)) {
    negative = true;
    s = s.slice(1);
  }
  if (!/^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(s)) return null;
  const [whole, fraction = ''] = s.split('.');
  const cents = Number(whole || '0') * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) return null;
  if (negative && !allowNegative) return null;
  return negative && cents !== 0 ? -cents : cents;
}

/** Cents as a plain decimal string without grouping: 123456 -> "1234.56", -5 -> "-0.05". */
export function centsToDecimalString(cents) {
  assertCents(cents);
  const abs = Math.abs(cents);
  const remainder = abs % 100;
  const whole = (abs - remainder) / 100; // exact: abs - remainder is a multiple of 100
  return `${cents < 0 ? '-' : ''}${whole}.${String(remainder).padStart(2, '0')}`;
}

const formatters = new Map();

function formatter(currency, signDisplay, showCents) {
  const key = `${currency}|${signDisplay}|${showCents}`;
  if (!formatters.has(key)) {
    formatters.set(key, new Intl.NumberFormat(LOCALE, {
      style: 'currency',
      currency,
      currencySign: 'standard', // never accounting brackets
      signDisplay,
      minimumFractionDigits: showCents ? 2 : 0,
      maximumFractionDigits: showCents ? 2 : 0,
    }));
  }
  return formatters.get(key);
}

/**
 * Formats cents for display: 123456 -> "$1,234.56", -500 -> "−$5.00".
 * Options:
 *   currency  ISO code (default USD)
 *   sign      'auto' (minus only), 'always' (+ and −), 'exceptZero' (+/− but not on zero)
 *   cents     false to round to whole units: "$1,235"
 */
export function formatMoney(cents, { currency = DEFAULT_CURRENCY, sign = 'auto', cents: showCents = true } = {}) {
  // Pass a decimal string so Intl formats the exact value, not a float.
  const text = formatter(currency, sign, showCents).format(centsToDecimalString(cents));
  return text.replace('-', MINUS);
}

/** Adds up a list of cent amounts, checking each one. */
export function sumCents(values) {
  let total = 0;
  for (const v of values) total += assertCents(v);
  return assertCents(total, 'total');
}

const compactFormatters = new Map();

/** Short form for chart axes: 150000 -> "$1.5K", 400000 -> "$4K", 50000 -> "$500". */
export function formatMoneyCompact(cents, { currency = DEFAULT_CURRENCY } = {}) {
  if (!compactFormatters.has(currency)) {
    compactFormatters.set(currency, new Intl.NumberFormat(LOCALE, {
      style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1,
    }));
  }
  return compactFormatters.get(currency).format(centsToDecimalString(cents)).replace('-', MINUS);
}
