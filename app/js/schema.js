// Database schema and migrations.
//
// MIGRATIONS[n] upgrades the database from version n to version n + 1, so
// SCHEMA_VERSION is always MIGRATIONS.length. To change the schema, ADD a new
// migration at the end. Never edit or remove an existing one: phones already
// on that version have run it. Every migration must keep existing data.
import { starterCategories, cardPaymentCategory } from './starter-categories.js';

export const DB_NAME = 'pocket-ledger';

export const STORES = {
  settings: 'settings',
  categories: 'categories',
  transactions: 'transactions',
  recurring: 'recurring',
  accounts: 'accounts',
  balances: 'balances',
  mortgages: 'mortgages',
  holdings: 'holdings',
  trades: 'trades',
  prices: 'prices',
  snapshots: 'snapshots',
  importUndo: 'importUndo', // copy of the data from just before the last import
};

export const MIGRATIONS = [
  // 0 -> 1: initial stores (see Data model in budget-app-prompt.md).
  function initialStores(db) {
    db.createObjectStore(STORES.settings, { keyPath: 'id' });
    db.createObjectStore(STORES.categories, { keyPath: 'id' });

    const transactions = db.createObjectStore(STORES.transactions, { keyPath: 'id' });
    transactions.createIndex('date', 'date');
    transactions.createIndex('categoryId', 'categoryId');
    transactions.createIndex('recurringId', 'recurringId');

    db.createObjectStore(STORES.recurring, { keyPath: 'id' });
    db.createObjectStore(STORES.accounts, { keyPath: 'id' });

    const balances = db.createObjectStore(STORES.balances, { keyPath: 'id' });
    balances.createIndex('accountId', 'accountId');
    balances.createIndex('accountId_date', ['accountId', 'date']);

    const mortgages = db.createObjectStore(STORES.mortgages, { keyPath: 'id' });
    mortgages.createIndex('accountId', 'accountId', { unique: true });

    db.createObjectStore(STORES.holdings, { keyPath: 'id' });

    const trades = db.createObjectStore(STORES.trades, { keyPath: 'id' });
    trades.createIndex('holdingId', 'holdingId');

    db.createObjectStore(STORES.prices, { keyPath: 'ticker' });
    db.createObjectStore(STORES.snapshots, { keyPath: 'date' });
  },

  // 1 -> 2: add the generic starter categories, only if there are no categories yet.
  // Data only (no store changes); never touches existing records.
  function addStarterCategories(db, transaction) {
    const store = transaction.objectStore(STORES.categories);
    const request = store.count();
    request.onsuccess = () => {
      if (request.result === 0) for (const category of starterCategories()) store.put(category);
    };
  },

  // 2 -> 3: a store for the automatic copy taken before an import ("Undo last import").
  function addImportUndoStore(db) {
    db.createObjectStore(STORES.importUndo, { keyPath: 'id' });
  },

  // 3 -> 4: credit cards. Transactions can name the card that paid ("cardAccountId",
  // indexed; records without one are simply not in the index), and a built-in
  // "Card payment" category (kind 'transfer') is added if there is none. Existing
  // records are not changed.
  function addCardPayments(db, transaction) {
    transaction.objectStore(STORES.transactions).createIndex('cardAccountId', 'cardAccountId');
    const categories = transaction.objectStore(STORES.categories);
    const request = categories.getAll();
    request.onsuccess = () => {
      if (!request.result.some((c) => c.kind === 'transfer')) categories.put(cardPaymentCategory());
    };
  },
];

export const SCHEMA_VERSION = MIGRATIONS.length;

/**
 * Runs the migrations needed to go from oldVersion to newVersion, in order.
 * Called from IndexedDB's upgradeneeded event with its versionchange transaction.
 */
export function runMigrations(db, transaction, oldVersion, newVersion = SCHEMA_VERSION) {
  if (newVersion > MIGRATIONS.length) throw new Error(`No migration to version ${newVersion}`);
  for (let version = oldVersion; version < newVersion; version += 1) {
    MIGRATIONS[version](db, transaction);
  }
}
