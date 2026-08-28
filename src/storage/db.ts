// Thin promise wrapper over IndexedDB. No other module touches `indexedDB`
// directly — everything funnels through this file and then through `store.ts`.

const DB_NAME = 'study-os-db';
const DB_VERSION = 1;

export type StoreName =
  | 'courses'
  | 'sessions'
  | 'files'
  | 'lessons'
  | 'questions'
  | 'dailyLogs'
  | 'meta';

interface StoreDef {
  name: StoreName;
  keyPath: string;
  indexes?: { name: string; keyPath: string }[];
}

const STORES: StoreDef[] = [
  { name: 'courses', keyPath: 'id' },
  { name: 'sessions', keyPath: 'id', indexes: [{ name: 'courseId', keyPath: 'courseId' }] },
  { name: 'files', keyPath: 'id' },
  {
    name: 'lessons',
    keyPath: 'id',
    indexes: [
      { name: 'sessionId', keyPath: 'sessionId' },
      { name: 'courseId', keyPath: 'courseId' },
    ],
  },
  {
    name: 'questions',
    keyPath: 'id',
    indexes: [
      { name: 'courseId', keyPath: 'courseId' },
      { name: 'sessionId', keyPath: 'sessionId' },
    ],
  },
  { name: 'dailyLogs', keyPath: 'date' },
  { name: 'meta', keyPath: 'key' },
];

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of STORES) {
        if (!db.objectStoreNames.contains(s.name)) {
          const store = db.createObjectStore(s.name, { keyPath: s.keyPath });
          for (const idx of s.indexes ?? []) {
            store.createIndex(idx.name, idx.keyPath, { unique: false });
          }
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
    req.onblocked = () => reject(new Error('IndexedDB open blocked'));
  });
  return dbPromise;
}

function tx<T>(store: StoreName, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode);
        const req = run(t.objectStore(store));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        t.onabort = () => reject(t.error);
      }),
  );
}

export function dbGetAll<T>(store: StoreName): Promise<T[]> {
  return tx<T[]>(store, 'readonly', (s) => s.getAll() as IDBRequest<T[]>);
}

export function dbGet<T>(store: StoreName, key: IDBValidKey): Promise<T | undefined> {
  return tx<T | undefined>(store, 'readonly', (s) => s.get(key) as IDBRequest<T | undefined>);
}

export function dbGetAllByIndex<T>(store: StoreName, index: string, key: IDBValidKey): Promise<T[]> {
  return tx<T[]>(store, 'readonly', (s) => s.index(index).getAll(key) as IDBRequest<T[]>);
}

export function dbPut<T>(store: StoreName, value: T): Promise<void> {
  return tx<IDBValidKey>(store, 'readwrite', (s) => s.put(value as unknown as Record<string, unknown>)).then(() => undefined);
}

export function dbDelete(store: StoreName, key: IDBValidKey): Promise<void> {
  return tx<undefined>(store, 'readwrite', (s) => s.delete(key)).then(() => undefined);
}

export function dbClear(store: StoreName): Promise<void> {
  return tx<undefined>(store, 'readwrite', (s) => s.clear()).then(() => undefined);
}

export async function dbClearAll(): Promise<void> {
  for (const s of STORES) {
    await dbClear(s.name);
  }
}
