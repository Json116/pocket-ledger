// Checks on the published app/ folder: Content-Security-Policy, icon set,
// allowed file types and no external resources.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read, appFiles } from './helpers.js';

const REQUIRED_ICONS = [
  // tabs
  'layout-grid', 'chart-pie', 'trending-up', 'landmark',
  // controls
  'settings', 'chevron-left', 'chevron-right', 'chevron-up', 'chevron-down', 'plus',
  // categories
  'house', 'shopping-cart', 'utensils', 'zap', 'car', 'repeat', 'heart',
  'shopping-bag', 'film', 'gift', 'piggy-bank', 'briefcase', 'ellipsis',
];

const ALLOWED_EXTENSIONS = ['.html', '.css', '.js', '.svg', '.png', '.woff2', '.webmanifest', '.txt'];

function csp(html) {
  const m = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/);
  assert.ok(m, 'CSP meta tag present');
  return Object.fromEntries(
    m[1].split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
      const [name, ...values] = d.split(/\s+/);
      return [name, values];
    }),
  );
}

test('index.html CSP allows only the app itself, plus connections to Finnhub', () => {
  const policy = csp(read('app/index.html'));
  assert.deepEqual(policy['default-src'], ["'none'"]);
  for (const d of ['script-src', 'style-src', 'font-src', 'img-src']) {
    assert.deepEqual(policy[d], ["'self'"], d);
  }
  assert.deepEqual(policy['connect-src'], ['https://finnhub.io']);
});

test('index.html is set up for the iPhone (viewport-fit=cover)', () => {
  const html = read('app/index.html');
  assert.match(html, /name="viewport"[^>]*viewport-fit=cover/);
  assert.doesNotMatch(html, /\sstyle="/, 'no inline style attributes (blocked by CSP)');
  assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)[^>]*>/, 'no inline scripts (blocked by CSP)');
});

test('icon sprite has every required icon and only plain shapes', () => {
  const sprite = read('app/icons/icons.svg');
  for (const id of REQUIRED_ICONS) assert.match(sprite, new RegExp(`<symbol id="${id}"`), id);
  const tags = new Set([...sprite.matchAll(/<(\w+)/g)].map((m) => m[1]));
  const allowed = new Set(['svg', 'symbol', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse']);
  for (const tag of tags) assert.ok(allowed.has(tag), `unexpected <${tag}> in sprite`);
});

test('app/ contains only expected file types', () => {
  for (const file of appFiles()) {
    if (file.endsWith('.DS_Store')) continue; // ignored by git
    assert.ok(ALLOWED_EXTENSIONS.some((ext) => file.endsWith(ext)), `unexpected file: ${file}`);
  }
});

test('app code loads nothing from the internet (only Finnhub may be contacted)', () => {
  const textFiles = appFiles().filter((f) => /\.(html|css|js|webmanifest)$/.test(f));
  for (const file of textFiles) {
    const urls = read(`app/${file}`).match(/https?:\/\/[^\s"'`)]+/g) ?? [];
    for (const url of urls) {
      const ok = url.startsWith('https://finnhub.io') || url === 'http://www.w3.org/2000/svg';
      assert.ok(ok, `${file} references ${url}`);
    }
  }
});

test('saved theme is applied in <head> before stylesheets, so the page never flashes', () => {
  const html = read('app/index.html');
  const init = html.indexOf('<script src="js/theme-init.js"></script>');
  assert.ok(init > 0 && init < html.indexOf('</head>'), 'theme-init.js in <head>');
  assert.ok(init < html.indexOf('css/theme.css'), 'before theme.css');
  const script = read('app/js/theme-init.js');
  assert.match(script, /localStorage\.getItem\('pocket-ledger-theme'\) === 'dark'/);
  assert.match(read('app/js/theme.js'), /THEME_KEY = 'pocket-ledger-theme'/);
});

test('the Light/Dark switch is in Settings, not on the home screen', () => {
  const html = read('app/index.html');
  const settingsStart = html.indexOf('id="screen-settings"');
  assert.ok(settingsStart > 0, 'Settings screen exists');
  const overview = html.slice(0, settingsStart);
  const settings = html.slice(settingsStart);
  assert.doesNotMatch(overview, /data-theme-option/);
  assert.match(settings, /data-theme-option="light"/);
  assert.match(settings, /data-theme-option="dark"/);
  assert.match(settings, /Your data is stored only on this device\. Export a backup regularly\./);
});

