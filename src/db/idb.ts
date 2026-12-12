/** Utilitários finos sobre a API do IndexedDB, sem dependências externas. */

export const DB_NAME = 'vila-dos-pequenos-dias';

export const STORES = ['habits', 'habitLogs', 'tasks', 'focusSessions', 'terrarium', 'preferences', 'timer', 'meta'] as const;
export type StoreName = (typeof STORES)[number];

/**
 * Migrações do banco. A posição `i` leva o banco da versão `i` para `i + 1`.
 * Para evoluir a estrutura, acrescente uma função aqui — nunca altere as anteriores.
 */
type Migration = (db: IDBDatabase, tx: IDBTransaction) => void;

const MIGRATIONS: Migration[] = [
  // 0 → 1: estrutura inicial
  (db) => {
    db.createObjectStore('habits', { keyPath: 'id' });
    const logs = db.createObjectStore('habitLogs', { keyPath: 'id' });
    logs.createIndex('byHabit', 'habitId');
    db.createObjectStore('tasks', { keyPath: 'id' });
    db.createObjectStore('focusSessions', { keyPath: 'id' });
    db.createObjectStore('terrarium', { keyPath: 'id' });
    db.createObjectStore('preferences', { keyPath: 'id' });
    db.createObjectStore('timer', { keyPath: 'id' });
    db.createObjectStore('meta', { keyPath: 'key' });
  },
];

export const DB_VERSION = MIGRATIONS.length;

export function openDatabase(name = DB_NAME, factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      request = factory.open(name, DB_VERSION);
    } catch (e) {
      reject(e);
      return;
    }
    request.onupgradeneeded = (event) => {
      const db = request.result;
      const tx = request.transaction!;
      for (let v = event.oldVersion; v < DB_VERSION; v++) MIGRATIONS[v](db, tx);
      tx.objectStore('meta').put({ key: 'schemaVersion', value: DB_VERSION });
    };
    request.onsuccess = () => {
      const db = request.result;
      // Outra aba abriu uma versão mais nova: fecha para não bloquear a migração dela.
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('blocked'));
  });
}

export function req<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Executa `body` numa transação e resolve somente após o commit.
 * Qualquer erro aborta a transação inteira — nada é gravado parcialmente.
 */
export function transact<T>(
  db: IDBDatabase,
  stores: StoreName[],
  mode: IDBTransactionMode,
  body: (tx: IDBTransaction) => Promise<T> | T,
): Promise<T> {
  return new Promise((resolve, reject) => {
    let tx: IDBTransaction;
    try {
      tx = db.transaction(stores, mode);
    } catch (e) {
      reject(e);
      return;
    }
    let result: T;
    let failure: unknown = null;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure ?? tx.error ?? new Error('Transação abortada'));
    tx.onerror = (ev) => {
      // Evita que o erro de uma requisição "vaze" como erro global; o abort cuida do resto.
      ev.preventDefault();
      failure = failure ?? (ev.target as IDBRequest).error;
      try {
        tx.abort();
      } catch {
        /* já abortada */
      }
    };
    Promise.resolve()
      .then(() => body(tx))
      .then(
        (r) => {
          result = r;
        },
        (e) => {
          failure = e;
          try {
            tx.abort();
          } catch {
            /* já finalizada */
          }
        },
      );
  });
}
