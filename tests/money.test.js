// Money helpers. All figures are made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMoney, centsToDecimalString, formatMoney, sumCents, isCents, assertCents } from '../app/js/money.js';

const MINUS = '−';

test('parseMoney: typical typed amounts', () => {
  assert.equal(parseMoney('12'), 1200);
  assert.equal(parseMoney('12.3'), 1230);
  assert.equal(parseMoney('12.34'), 1234);
  assert.equal(parseMoney('12.'), 1200);
  assert.equal(parseMoney('.5'), 50);
  assert.equal(parseMoney('0.07'), 7);
  assert.equal(parseMoney('0'), 0);
  assert.equal(parseMoney('  45.6 '), 4560);
  assert.equal(parseMoney('1,234.56'), 123456);
  assert.equal(parseMoney('$1,234.56'), 123456);
  assert.equal(parseMoney('1234567.89'), 123456789);
});

test('parseMoney: avoids floating-point errors', () => {
  // 0.1 + 0.2 style traps and values that are inexact as floats
  assert.equal(parseMoney('0.29'), 29);
  assert.equal(parseMoney('1.15'), 115);
  assert.equal(parseMoney('4.35'), 435);
  assert.equal(parseMoney('19.99'), 1999);
  assert.equal(parseMoney('1005.03'), 100503);
});

test('parseMoney: rejects invalid input', () => {
  for (const bad of ['', ' ', '.', 'abc', '12a', '1.234', '1.2.3', '--5', '5-', '1e3', 'NaN', 'Infinity', '$', '+5']) {
    assert.equal(parseMoney(bad), null, JSON.stringify(bad));
  }
  assert.equal(parseMoney(null), null);
  assert.equal(parseMoney(12), null);
  assert.equal(parseMoney('999999999999999999'), null, 'too large to be safe');
});

test('parseMoney: negatives only when allowed', () => {
  assert.equal(parseMoney('-5'), null);
  assert.equal(parseMoney('-5', { allowNegative: true }), -500);
  assert.equal(parseMoney(`${MINUS}5.25`, { allowNegative: true }), -525);
  assert.equal(parseMoney('-$1,000', { allowNegative: true }), -100000);
  assert.ok(Object.is(parseMoney('-0', { allowNegative: true }), 0), 'no negative zero');
});

test('centsToDecimalString', () => {
  assert.equal(centsToDecimalString(0), '0.00');
  assert.equal(centsToDecimalString(5), '0.05');
  assert.equal(centsToDecimalString(50), '0.50');
  assert.equal(centsToDecimalString(123456), '1234.56');
  assert.equal(centsToDecimalString(-5), '-0.05');
  assert.equal(centsToDecimalString(-123456), '-1234.56');
  assert.equal(centsToDecimalString(Number.MAX_SAFE_INTEGER), '90071992547409.91');
  assert.throws(() => centsToDecimalString(1.5));
});

test('parseMoney and centsToDecimalString round-trip', () => {
  for (const cents of [0, 1, 9, 10, 99, 100, 101, 1999, 123456, 100000000]) {
    assert.equal(parseMoney(centsToDecimalString(cents)), cents);
  }
});

test('formatMoney: US dollars with grouping and cents', () => {
  assert.equal(formatMoney(0), '$0.00');
  assert.equal(formatMoney(5), '$0.05');
  assert.equal(formatMoney(123456), '$1,234.56');
  assert.equal(formatMoney(100000000), '$1,000,000.00');
});

test('formatMoney: negatives use a minus sign, never brackets', () => {
  assert.equal(formatMoney(-500), `${MINUS}$5.00`);
  assert.equal(formatMoney(-123456), `${MINUS}$1,234.56`);
  assert.doesNotMatch(formatMoney(-500), /[()]/);
  assert.doesNotMatch(formatMoney(-500), /-/, 'no hyphen-minus');
});

test('formatMoney: sign options for changes', () => {
  assert.equal(formatMoney(321860, { sign: 'always' }), '+$3,218.60');
  assert.equal(formatMoney(-321860, { sign: 'always' }), `${MINUS}$3,218.60`);
  assert.equal(formatMoney(0, { sign: 'exceptZero' }), '$0.00');
  assert.equal(formatMoney(1, { sign: 'exceptZero' }), '+$0.01');
});

test('formatMoney: whole units when cents are hidden', () => {
  assert.equal(formatMoney(296000, { cents: false }), '$2,960');
  assert.equal(formatMoney(123450, { cents: false }), '$1,235', 'rounds half up');
  assert.equal(formatMoney(123449, { cents: false }), '$1,234');
});

test('formatMoney: exact for large values (no float rounding)', () => {
  assert.equal(formatMoney(9007199254740991), '$90,071,992,547,409.91');
});

test('sumCents and cents checks', () => {
  assert.equal(sumCents([]), 0);
  assert.equal(sumCents([10, 20, 30]), 60);
  assert.equal(sumCents([1999, -500]), 1499);
  assert.throws(() => sumCents([10, 0.5]));
  assert.throws(() => sumCents([Number.MAX_SAFE_INTEGER, 1]));
  assert.equal(isCents(100), true);
  assert.equal(isCents(1.1), false);
  assert.equal(isCents('100'), false);
  assert.throws(() => assertCents(NaN), /whole number of cents/);
});
