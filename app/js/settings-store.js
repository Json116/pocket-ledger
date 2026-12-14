// The single Settings record, stored in IndexedDB on this device.
// (The light/dark theme is a display preference kept separately: see theme.js.)
import { get, put } from './db.js';
import { SCHEMA_VERSION, STORES } from './schema.js';
import { DEFAULT_CURRENCY } from './money.js';

export const SETTINGS_ID = 'settings';

export function defaultSettings() {
  return {
    id: SETTINGS_ID,
    currency: DEFAULT_CURRENCY,
    finnhubApiKey: '',     // entered on the phone; never in code, never exported
    lastExportDate: null,  // "YYYY-MM-DD" of the last backup export
    schemaVersion: SCHEMA_VERSION,
  };
}

/** Loads Settings, creating the record with defaults on first run. */
export async function loadSettings() {
  const stored = await get(STORES.settings, SETTINGS_ID);
  if (stored && stored.schemaVersion === SCHEMA_VERSION) return { ...defaultSettings(), ...stored };
  return put(STORES.settings, { ...defaultSettings(), ...stored, schemaVersion: SCHEMA_VERSION });
}

/** Changes some settings and saves them. Returns the saved record. */
export async function updateSettings(changes) {
  const current = await loadSettings();
  return put(STORES.settings, { ...current, ...changes, id: SETTINGS_ID });
}
