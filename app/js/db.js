// IndexedDB wrapper. ALL financial data lives here, on this device only.
// Nothing in this file sends data anywhere.
import { DB_NAME, SCHEMA_VERSION, STORES, runMigrations } from './schema.js';
import { stamp } from './records.js';

let dbPromise = null;

/** Opens (and if needed creates or upgrades) the database. Shared connection. */
export function openDB() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in globalThis)) {
        reject(new Error('This browser has no on-device storage (IndexedDB).'));
        return;
      }
      const request = indexedDB.open(DB_NAME, SCHEMA_VERSION);
      request.onupgradeneeded = (event) => {
        runMigrations(request.result, request.transaction, event.oldVersion, event.newVersion);
      };
      request.onsuccess = () => {
        const db = request.result;
        // A newer version of the app (e.g. in another tab) wants to upgrade:
        // close this connection so the upgrade isn't blocked.
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        dbPromise = null;
        reject(request.error);
      };
      request.onblocked = () => {
        console.warn('Database upgrade is waiting for another open copy of the app to close.');
      };
    });
  }
  return dbPromise;
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Transaction aborted'));
  });
}

async function read(storeName, run) {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readonly');
  const result = await requestResult(run(tx.objectStore(storeName)));
  return result;
}

/** One record by its key, or undefined. */
export function get(storeName, key) {
  return read(storeName, (store) => store.get(key));
}

/** All records in a store. */
export function getAll(storeName) {
  return read(storeName, (store) => store.getAll());
}

/** All records whose index matches a value (or IDBKeyRange). */
export function getAllByIndex(storeName, indexName, query) {
  return read(storeName, (store) => store.index(indexName).getAll(query));
}

/** Number of records in a store. */
export function count(storeName) {
  return read(storeName, (store) => store.count());
}

/** Saves one record (sets id/createdAt/updatedAt). Returns the saved record. */
export async function put(storeName, record) {
  const [saved] = await writeMany([{ store: storeName, put: record }]);
  return saved;
}

/** Deletes one record by key. */
export async function remove(storeName, key) {
  await writeMany([{ store: storeName, delete: key }]);
}

/**
 * Applies several changes in ONE transaction: either all succeed or none do.
 * Each op is { store, put: record } | { store, delete: key } | { store, clear: true }.
 * Add restore: true to a put to save the record exactly as given (restoring a backup
 * keeps its ids and timestamps).
 * { store, add: record } saves the record only if nothing has its key yet (never
 * overwrites): used so a recurring item can never create the same transaction twice.
 * Returns the saved records of the put ops, in order.
 */
export async function writeMany(ops) {
  const db = await openDB();
  const storeNames = [...new Set(ops.map((op) => op.store))];
  const tx = db.transaction(storeNames, 'readwrite');
  const done = transactionDone(tx);
  const saved = [];
  try {
    for (const op of ops) {
      const store = tx.objectStore(op.store);
      if (op.clear) store.clear();
      else if ('delete' in op) store.delete(op.delete);
      else if (op.add) {
        const record = stamp(op.add);
        const existing = store.getKey(record.id);
        existing.onsuccess = () => {
          if (existing.result === undefined) store.add(record);
        };
        saved.push(record);
      } else if (op.put) {
        // Stores keyed by something other than id (prices, snapshots) keep their own key.
        let record;
        if (op.restore) record = op.put;
        else if (store.keyPath === 'id') record = stamp(op.put);
        else record = { ...op.put, updatedAt: new Date().toISOString() };
        store.put(record);
        saved.push(record);
      } else throw new Error(`Unknown operation on ${op.store}`);
    }
  } catch (error) {
    tx.abort();
    await done.catch(() => {});
    throw error;
  }
  await done;
  return saved;
}

/** Record counts for every store (for Settings and checks). */
export async function countAll() {
  const entries = await Promise.all(Object.values(STORES).map(async (name) => [name, await count(name)]));
  return Object.fromEntries(entries);
}
