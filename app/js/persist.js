// Asks the browser to keep this app's storage, so iOS is less likely to clear it.

/**
 * Requests persistent storage. Returns true if storage is persistent,
 * false if the browser refused, or null if it can't tell.
 */
export async function requestPersistence(storage = globalThis.navigator?.storage) {
  if (!storage?.persist) return null;
  try {
    if (storage.persisted && (await storage.persisted())) return true;
    return await storage.persist();
  } catch {
    return null;
  }
}
