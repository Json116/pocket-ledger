// Record helpers: every stored record has id, createdAt and updatedAt.

/** A random unique id. Uses crypto.randomUUID where available (secure pages). */
export function newId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Returns a copy of record ready to save: keeps or creates its id, keeps
 * createdAt (or sets it now) and sets updatedAt to now (ISO timestamps).
 */
export function stamp(record, now = new Date()) {
  const time = now.toISOString();
  return {
    ...record,
    id: record.id ?? newId(),
    createdAt: record.createdAt ?? time,
    updatedAt: time,
  };
}
