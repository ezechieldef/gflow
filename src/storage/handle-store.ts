const DB = 'atelier-handles'
const STORE = 'kv'
const KEY = 'root'

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
}

export async function saveHandle(h: FileSystemDirectoryHandle): Promise<void> {
  const db = await open()
  await new Promise<void>((res, rej) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(h, KEY)
    tx.oncomplete = () => res()
    tx.onerror = () => rej(tx.error)
  })
  db.close()
}

export async function loadHandle(): Promise<FileSystemDirectoryHandle | null> {
  const db = await open()
  const v = await new Promise<FileSystemDirectoryHandle | undefined>((res, rej) => {
    const r = db.transaction(STORE).objectStore(STORE).get(KEY)
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
  db.close()
  return v ?? null
}

export async function ensurePermission(
  h: FileSystemDirectoryHandle,
  interactive: boolean,
): Promise<'granted' | 'prompt' | 'denied'> {
  const opts = { mode: 'readwrite' } as const
  const q = await (h as any).queryPermission(opts)
  if (q === 'granted' || !interactive) return q
  return (h as any).requestPermission(opts)
}
