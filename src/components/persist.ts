/** Keeps the workspace in this browser (IndexedDB). Nothing is sent anywhere. */
const DB = "supply-signal";
const STORE = "state";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest): Promise<T | undefined> {
  try {
    const db = await open();
    return await new Promise<T>((resolve, reject) => {
      const request = fn(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result as T);
      request.onerror = () => reject(request.error);
    });
  } catch {
    // private windows may block storage; the app still works for the session
    return undefined;
  }
}

export const loadState = <T,>(key: string) => run<T>("readonly", (s) => s.get(key));
export const saveState = (key: string, value: unknown) => run("readwrite", (s) => s.put(value, key));
export const removeState = (key: string) => run("readwrite", (s) => s.delete(key));
export const stateKeys = async () => ((await run<IDBValidKey[]>("readonly", (s) => s.getAllKeys())) ?? []).map(String);
