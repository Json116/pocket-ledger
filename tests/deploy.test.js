// Home-screen app, offline support and deployment (build step 7).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { read, appFiles, APP } from './helpers.js';
import { THEME_COLORS } from '../app/js/theme.js';

const manifest = JSON.parse(read('app/manifest.webmanifest'));

/** Width and height from a PNG file's header. */
function pngSize(relPath) {
  const bytes = readFileSync(join(APP, relPath));
  assert.equal(bytes.toString('ascii', 1, 4), 'PNG', `${relPath} is a PNG`);
  return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
}

test('manifest: standalone, portrait, starts in the app folder', () => {
  assert.equal(manifest.name, 'Pocket Ledger');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.orientation, 'portrait');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.theme_color, THEME_COLORS.light);
  assert.equal(manifest.background_color, THEME_COLORS.light);
});

test('icons exist at the sizes they claim', () => {
  for (const icon of manifest.icons) assert.equal(pngSize(icon.src), icon.sizes, icon.src);
  assert.ok(manifest.icons.some((i) => i.purpose === 'maskable'));
  assert.equal(pngSize('icons/apple-touch-icon.png'), '180x180');
});

test('index.html: manifest, apple-touch-icon and theme-color set up for the home screen', () => {
  const html = read('app/index.html');
  assert.match(html, /<link rel="manifest" href="manifest\.webmanifest">/);
  assert.match(html, /<link rel="apple-touch-icon" href="icons\/apple-touch-icon\.png">/);
  assert.match(html, new RegExp(`<meta name="theme-color" content="${THEME_COLORS.light}">`));
  assert.ok(html.indexOf('name="theme-color"') < html.indexOf('js/theme-init.js'), 'theme-color meta exists before theme-init runs');
  assert.match(html, /id="update-banner"[^>]*hidden>Update available\. Tap to reload\.</);
});

test('theme-color follows the in-app theme (page background), not the system', () => {
  const css = read('app/css/theme.css');
  const bgs = [...css.matchAll(/--color-bg:\s*(#[0-9A-Fa-f]{6})/g)].map((m) => m[1].toUpperCase());
  assert.deepEqual(bgs.slice(0, 2), [THEME_COLORS.light, THEME_COLORS.dark]);
  assert.match(read('app/js/theme-init.js'), new RegExp(`'content', '${THEME_COLORS.dark}'`));
  assert.match(read('app/js/theme.js'), /setAttribute\('content', THEME_COLORS\[theme\]\)/);
  assert.doesNotMatch(read('app/index.html'), /prefers-color-scheme/);
});

test('service worker caches every app file (and only app files)', () => {
  const sw = read('app/sw.js');
  const listed = [...sw.match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const expected = appFiles().filter((f) => !f.endsWith('.DS_Store') && !f.endsWith('.txt') && f !== 'sw.js').sort();
  assert.deepEqual(listed.filter((f) => f !== './').sort(), expected, 'run: npm run sw-files');
  assert.ok(listed.includes('./'));
});

test('service worker: own files only, versioned by the deploy, never reloads by itself', () => {
  const sw = read('app/sw.js');
  assert.match(sw, /if \(request\.method !== 'GET' \|\| url\.origin !== self\.location\.origin\) return;/, 'other sites (Finnhub) are never cached');
  assert.match(sw, /const VERSION = '__BUILD_VERSION__';/, 'placeholder the workflow replaces');
  const install = sw.slice(sw.indexOf("addEventListener('install'"), sw.indexOf("addEventListener('activate'"));
  assert.doesNotMatch(install, /skipWaiting/, 'a new version never takes over during install');
  assert.match(sw, /event\.data === 'skip-waiting'/, 'only when the banner is tapped');
  const updates = read('app/js/updates.js');
  assert.match(updates, /worker\.postMessage\('skip-waiting'\)/);
  assert.match(updates, /banner\.onclick/);
  assert.equal((updates.match(/location\.reload\(\)/g) ?? []).length, 1, 'one reload, after the tap');
});

test('deploy workflow: manual only, tests first, stamps the version, publishes app/', () => {
  const yml = read('.github/workflows/deploy.yml');
  const on = yml.match(/^on:\n((?: .*\n)+)/m)[1];
  assert.equal(on.trim(), 'workflow_dispatch:', 'no push or schedule triggers');
  assert.ok(yml.indexOf('npm test') < yml.indexOf('deploy-pages'), 'tests run before deploying');
  assert.match(yml, /sed -i "s\/__BUILD_VERSION__\//);
  assert.match(yml, /path: app\n/);
});
