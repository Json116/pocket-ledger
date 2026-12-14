// Checks that theme.css defines the approved "Bold Cards" palette exactly,
// and that no other stylesheet hard-codes colours or sizes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read, appFiles } from './helpers.js';

const css = read('app/css/theme.css');
const darkStart = css.indexOf(':root[data-theme="dark"]');
const lightBlock = css.slice(0, darkStart);
const darkBlock = css.slice(darkStart);

function varValue(block, name) {
  const m = block.match(new RegExp(`${name}:\\s*([^;]+);`));
  return m ? m[1].trim() : undefined;
}

// [variable, light, dark] from budget-app-prompt.md, Colour palette.
const PALETTE = [
  ['--color-bg', '#F2F4F7', '#0E1017'],
  ['--color-surface', '#FFFFFF', '#181B24'],
  ['--color-border', '#E6E9EF', '#262A36'],
  ['--color-divider', '#EEF0F4', '#20242F'],
  ['--color-track', '#EEF0F4', '#262A36'],
  ['--color-text', '#141826', '#F1F3F8'],
  ['--color-text-secondary', '#475067', '#C3C9D6'],
  ['--color-text-muted', '#5A6378', '#9AA3B5'],
  ['--color-accent', '#3B3FD8', '#8B8FF5'],
  ['--color-accent-soft', '#ECEBFD', '#262A52'],
  ['--color-on-accent', '#FFFFFF', '#FFFFFF'],
  ['--color-hero', '#3B3FD8', '#3B3FD8'],
  ['--color-on-hero-muted', '#DCDDFB', '#DCDDFB'],
  ['--color-positive', '#1E7A52', '#5CC38A'],
  ['--color-positive-soft', '#E6F6EF', '#173326'],
  ['--color-warning', '#9A5B00', '#E0A33A'],
  ['--color-warning-soft', '#FDF3DC', '#3A2E14'],
  ['--color-warning-chip-text', '#8A5200', '#F0C46A'],
  ['--color-negative', '#C2341D', '#F2766B'],
  ['--color-negative-soft', '#FDECE7', '#3A1C18'],
];

// [name, solid, light tile, light icon]
const CATEGORIES = [
  ['indigo', '#3B3FD8', '#ECEBFD', '#3B3FD8'],
  ['green', '#12A37A', '#E6F6EF', '#12805F'],
  ['orange', '#F06A3C', '#FDEDE4', '#C2410C'],
  ['blue', '#2B9AE3', '#E5F2FC', '#1F6FAE'],
  ['purple', '#9B5DE5', '#F1EAFE', '#7C3AED'],
  ['amber', '#E8A317', '#FDF3DC', '#A16207'],
  ['teal', '#14B8A6', '#E0F7F4', '#0F766E'],
  ['pink', '#E0457B', '#FDE8EF', '#B4235A'],
];

test('light and dark palettes match the approved values', () => {
  for (const [name, light, dark] of PALETTE) {
    assert.equal(varValue(lightBlock, name), light, `${name} (light)`);
    assert.equal(varValue(darkBlock, name), dark, `${name} (dark)`);
  }
});

test('light is the default; dark only when chosen in the app (not the system setting)', () => {
  assert.ok(darkStart > 0, 'dark block uses :root[data-theme="dark"]');
  assert.doesNotMatch(css, /prefers-color-scheme/);
  assert.equal(varValue(lightBlock, 'color-scheme'), 'light');
  assert.equal(varValue(darkBlock, 'color-scheme'), 'dark');
});

test('pressed shades exist for accent and negative in both modes', () => {
  for (const name of ['--color-accent-pressed', '--color-negative-pressed']) {
    assert.ok(varValue(lightBlock, name), `${name} (light)`);
    assert.ok(varValue(darkBlock, name), `${name} (dark)`);
  }
});

test('eight category colours with tiles and icons; dark tiles mix ~18% over surface', () => {
  for (const [name, solid, tile, icon] of CATEGORIES) {
    assert.equal(varValue(lightBlock, `--cat-${name}`), solid);
    assert.equal(varValue(lightBlock, `--cat-${name}-tile`), tile);
    assert.equal(varValue(lightBlock, `--cat-${name}-icon`), icon);
    assert.match(varValue(darkBlock, `--cat-${name}-tile`), new RegExp(`color-mix\\(.*--cat-${name}\\b.*--color-surface`));
    assert.equal(varValue(darkBlock, `--cat-${name}-icon`), `var(--cat-${name})`);
  }
  assert.equal(varValue(lightBlock, '--dark-tile-opacity'), '18%');
});

test('dark mode has no shadows', () => {
  for (const name of ['--shadow-card', '--shadow-header-button', '--shadow-hero', '--shadow-add']) {
    assert.ok(varValue(lightBlock, name), `${name} (light)`);
    assert.equal(varValue(darkBlock, name), 'none', `${name} (dark)`);
  }
});

test('type scale, spacing scale and radii are defined', () => {
  const type = { 11: '0.6875rem', 12: '0.75rem', 13: '0.8125rem', 14: '0.875rem', 16: '1rem', 18: '1.125rem', 20: '1.25rem', 28: '1.75rem', 34: '2.125rem', 38: '2.375rem' };
  for (const [px, rem] of Object.entries(type)) assert.equal(varValue(lightBlock, `--text-${px}`), rem);
  for (const px of [4, 6, 8, 10, 12, 14, 16, 20, 22, 24, 32]) assert.equal(varValue(lightBlock, `--space-${px}`), `${px}px`);
  const radii = { hero: '28px', card: '24px', sheet: '24px', group: '22px', tile: '20px', add: '18px', 'header-button': '14px', icon: '12px', 'icon-small': '10px' };
  for (const [name, val] of Object.entries(radii)) assert.equal(varValue(lightBlock, `--radius-${name}`), val);
});

test('Manrope is self-hosted for weights 500-800', () => {
  const files = appFiles();
  for (const w of [500, 600, 700, 800]) {
    const file = `fonts/manrope-latin-${w}-normal.woff2`;
    assert.ok(files.includes(file), `${file} exists`);
    assert.ok(css.includes(`url("../${file}")`), `${file} referenced in @font-face`);
  }
  assert.doesNotMatch(css, /url\(["']?https?:/, 'no fonts loaded from the web');
});

test('no stylesheet other than theme.css hard-codes colours or sizes', () => {
  const others = appFiles().filter((f) => f.endsWith('.css') && f !== 'css/theme.css');
  for (const file of others) {
    const text = read(`app/${file}`).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(text, /#[0-9a-fA-F]{3,8}\b/, `${file}: hex colour`);
    assert.doesNotMatch(text, /\b(rgba?|hsla?|oklch|lab)\(/, `${file}: colour function`);
    assert.doesNotMatch(text, /\b\d*\.?\d+(px|rem)\b/, `${file}: px/rem size (use a variable)`);
  }
});
