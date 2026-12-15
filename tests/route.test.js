// Navigation routes and month labels.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute, tabFor, TABS } from '../app/js/route.js';
import { formatMonthShort, formatMonthName } from '../app/js/dates.js';

test('parseRoute: tabs, settings and fallbacks', () => {
  assert.equal(parseRoute(''), 'overview');
  assert.equal(parseRoute('#/'), 'overview');
  for (const tab of TABS) assert.equal(parseRoute(`#/${tab}`), tab);
  assert.equal(parseRoute('#/settings'), 'settings');
  assert.equal(parseRoute('#/budget/2026-12'), 'budget');
  assert.equal(parseRoute('#/nope'), 'overview');
  assert.equal(parseRoute('#/toString'), 'overview', 'no prototype names');
  assert.equal(parseRoute('#/__proto__'), 'overview');
});

test('parseRoute: the component gallery is local-preview only', () => {
  assert.equal(parseRoute('#/gallery'), 'overview');
  assert.equal(parseRoute('#/gallery', { allowDev: true }), 'gallery');
});

test('tabFor: settings and gallery highlight Overview', () => {
  assert.equal(tabFor('budget'), 'budget');
  assert.equal(tabFor('settings'), 'overview');
  assert.equal(tabFor('gallery'), 'overview');
});

test('month labels', () => {
  assert.equal(formatMonthShort('2026-12'), 'Dec 2026');
  assert.equal(formatMonthShort('2027-01'), 'Jan 2027');
  assert.equal(formatMonthName('2026-12'), 'December');
});

test('Manage categories is a screen under the Budget tab', () => {
  assert.equal(parseRoute('#/categories'), 'categories');
  assert.equal(tabFor('categories'), 'budget');
});
