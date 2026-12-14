// Shared helpers for tests that read the app's files.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const APP = join(ROOT, 'app');

export function read(relPath) {
  return readFileSync(join(ROOT, relPath), 'utf8');
}

/** All files under app/, as paths relative to app/. */
export function appFiles(dir = APP) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? appFiles(full) : [relative(APP, full)];
  });
}
