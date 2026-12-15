// Rewrites the FILES list in app/sw.js from what is in app/ (run: npm run sw-files).
// tests/deploy.test.js fails if the list is out of date.
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = fileURLToPath(new URL('../app', import.meta.url));
const SW = join(APP, 'sw.js');

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? files(full) : [relative(APP, full)];
  });
}

const list = files(APP)
  .filter((f) => !f.endsWith('.DS_Store') && !f.endsWith('.txt') && f !== 'sw.js')
  .map((f) => f.split('\\').join('/'))
  .sort();
const block = `const FILES = [\n  './',\n${list.map((f) => `  '${f}',\n`).join('')}];`;
const source = readFileSync(SW, 'utf8');
const updated = source.replace(/const FILES = \[[\s\S]*?\];/, block);
writeFileSync(SW, updated);
console.log(updated === source ? 'sw.js file list already up to date.' : `sw.js now lists ${list.length + 1} entries.`);
