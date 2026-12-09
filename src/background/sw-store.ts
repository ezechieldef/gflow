const DB = 'atelier-sw'
const STORES = ['state', 'pending'] as const
export type SwStoreName = (typeof STORES)[number]

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => STORES.forEach(s => r.result.createObjectStore(s))
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
}

async function tx<T>(store: SwStoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((res, rej) => {
      const t = db.transaction(store, mode)
      const r = fn(t.objectStore(store))
      t.oncomplete = () => res(r.result)
      t.onerror = () => rej(t.error)
    })
  } finally {
    db.close()
  }
}

export const swPut = (s: SwStoreName, key: string, v: unknown) => tx(s, 'readwrite', o => o.put(v, key)).then(() => {})
export const swGet = <T>(s: SwStoreName, key: string) => tx<T | undefined>(s, 'readonly', o => o.get(key))
export const swDelete = (s: SwStoreName, key: string) => tx(s, 'readwrite', o => o.delete(key)).then(() => {})
export const swAll = async <T>(s: SwStoreName): Promise<[string, T][]> => {
  const [keys, vals] = await Promise.all([
    tx<IDBValidKey[]>(s, 'readonly', o => o.getAllKeys()),
    tx<T[]>(s, 'readonly', o => o.getAll()),
  ])
  return keys.map((k, i) => [String(k), vals[i]])
}
