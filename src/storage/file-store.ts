export interface FileStore {
  read(path: string): Promise<Uint8Array | null>
  write(path: string, data: Uint8Array | Blob): Promise<void>
  writeAtomic(path: string, data: Uint8Array): Promise<void>
  move(from: string, to: string): Promise<void>
  remove(path: string): Promise<void>
  exists(path: string): Promise<boolean>
  list(dir: string): Promise<string[]>
}

export function safeName(s: string): string {
  // eslint-disable-next-line no-control-regex
  const clean = s.replace(/[\/\\:*?"<>|\u0000-\u001f]/g, '-').trim()
  return clean === '' ? 'sans-nom' : clean
}

const split = (p: string) => p.split('/').filter(Boolean)

async function toBytes(d: Uint8Array | Blob): Promise<Uint8Array> {
  return d instanceof Uint8Array ? d : new Uint8Array(await d.arrayBuffer())
}

export class MemoryFileStore implements FileStore {
  files = new Map<string, Uint8Array>()
  /** Test hook: si défini, writeAtomic lève cette erreur sans modifier le fichier. */
  failAtomic: Error | null = null
  atomicWrites = 0

  async read(path: string) {
    const f = this.files.get(path)
    return f ? f.slice() : null
  }
  async write(path: string, data: Uint8Array | Blob) {
    this.files.set(path, await toBytes(data))
  }
  async writeAtomic(path: string, data: Uint8Array) {
    this.atomicWrites++
    if (this.failAtomic) throw this.failAtomic
    this.files.set(path, data.slice())
  }
  async move(from: string, to: string) {
    const f = this.files.get(from)
    if (!f) throw new Error(`Fichier introuvable : ${from}`)
    this.files.set(to, f)
    this.files.delete(from)
  }
  async remove(path: string) {
    this.files.delete(path)
  }
  async exists(path: string) {
    return this.files.has(path)
  }
  async list(dir: string) {
    const prefix = dir.replace(/\/$/, '') + '/'
    const out = new Set<string>()
    for (const k of this.files.keys())
      if (k.startsWith(prefix)) out.add(k.slice(prefix.length).split('/')[0])
    return [...out]
  }
}

export class FsaFileStore implements FileStore {
  constructor(private root: FileSystemDirectoryHandle) {}

  private async dir(parts: string[], create: boolean) {
    let d = this.root
    for (const p of parts) d = await d.getDirectoryHandle(p, { create })
    return d
  }
  private async fileHandle(path: string, create: boolean) {
    const parts = split(path)
    const name = parts.pop()!
    const d = await this.dir(parts, create)
    return d.getFileHandle(name, { create })
  }

  async read(path: string) {
    try {
      const fh = await this.fileHandle(path, false)
      return new Uint8Array(await (await fh.getFile()).arrayBuffer())
    } catch (e) {
      if ((e as DOMException).name === 'NotFoundError') return null
      throw e
    }
  }
  async write(path: string, data: Uint8Array | Blob) {
    const fh = await this.fileHandle(path, true)
    const w = await fh.createWritable()
    await w.write(data as FileSystemWriteChunkType)
    await w.close()
  }
  async writeAtomic(path: string, data: Uint8Array) {
    // createWritable() écrit déjà dans un fichier temporaire et ne remplace
    // l'original qu'au close() : un échec ou une fermeture laisse l'ancien intact.
    await this.write(path, data)
  }
  async move(from: string, to: string) {
    const data = await this.read(from)
    if (!data) throw new Error(`Fichier introuvable : ${from}`)
    await this.write(to, data)
    await this.remove(from)
  }
  async remove(path: string) {
    const parts = split(path)
    const name = parts.pop()!
    try {
      const d = await this.dir(parts, false)
      await d.removeEntry(name)
    } catch (e) {
      if ((e as DOMException).name !== 'NotFoundError') throw e
    }
  }
  async exists(path: string) {
    try {
      await this.fileHandle(path, false)
      return true
    } catch {
      return false
    }
  }
  async list(dir: string) {
    try {
      const d = await this.dir(split(dir), false)
      const out: string[] = []
      for await (const name of (d as any).keys()) out.push(name)
      return out
    } catch {
      return []
    }
  }
}
