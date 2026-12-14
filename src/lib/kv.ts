/**
 * Almacén local del POS (IndexedDB con respaldo en localStorage).
 *
 * Por qué IndexedDB: la cola offline puede crecer mucho en un corte largo
 * (cobros, comandas, notas) y `localStorage` tiene techo de 5-10 MB, es
 * síncrono (traba la pantalla al escribir) y revienta con cuota llena.
 * IndexedDB da espacio real, escribe fuera del hilo de pintado y aguanta
 * mejor un turno completo sin señal.
 *
 * Si el navegador no tiene IndexedDB (modo privado antiguo, kiosco raro),
 * se cae solo a `localStorage`: nunca se pierde trabajo por eso.
 */

const DB_NAME = "orderly-pos";
const STORE = "kv";
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function localGet(key: string): unknown {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function localSet(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* cuota llena: en IndexedDB sí cabe */
  }
}

function localDel(key: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* nada que hacer */
  }
}

/** Lee un valor. Si sólo está en localStorage (versión vieja), lo migra. */
export async function kvGet<T>(key: string): Promise<T | null> {
  const db = await openDb();
  if (!db) return (localGet(key) as T) ?? null;
  const value = await new Promise<T | null>((resolve) => {
    try {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  if (value !== null && value !== undefined) return value;

  // Migración desde la versión que guardaba en localStorage.
  const legacy = localGet(key) as T | null;
  if (legacy !== null && legacy !== undefined) {
    void kvSet(key, legacy);
    localDel(key);
    return legacy;
  }
  return null;
}

/** Escribe sin bloquear la pantalla; si IndexedDB falla, usa localStorage. */
export async function kvSet<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  if (!db) {
    localSet(key, value);
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(value as unknown as never, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => {
        localSet(key, value);
        resolve();
      };
      tx.onabort = () => {
        localSet(key, value);
        resolve();
      };
    } catch {
      localSet(key, value);
      resolve();
    }
  });
}

export async function kvDelete(key: string): Promise<void> {
  localDel(key);
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
