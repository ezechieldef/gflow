import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { AtelierDb } from '../src/storage/db'
import { MemoryFileStore } from '../src/storage/file-store'

const wasmBinary = readFileSync(createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm'))
const open = (s: MemoryFileStore) => AtelierDb.open(s, { wasmBinary: wasmBinary.buffer.slice(wasmBinary.byteOffset, wasmBinary.byteOffset + wasmBinary.byteLength) as ArrayBuffer })

describe('AtelierDb', () => {
  it('crée atelier.sqlite et les 7 tables sur un dossier vide', async () => {
    const s = new MemoryFileStore()
    const db = await open(s)
    const names = db.all<{ name: string }>("select name from sqlite_master where type='table' order by name").map(r => r.name)
    for (const t of ['asset', 'character', 'character_image', 'generation', 'generation_ingredient', 'project', 'scene'])
      expect(names).toContain(t)
    await db.close()
    expect(await s.exists('atelier.sqlite')).toBe(true)
  })

  it('retrouve les données après flush et réouverture', async () => {
    const s = new MemoryFileStore()
    const db = await open(s)
    db.run("insert into project(id,name,created_at,updated_at) values('p1','BAYLO',1,1)")
    await db.flush()
    const db2 = await open(s)
    expect(db2.all<{ name: string }>('select name from project')).toEqual([{ name: 'BAYLO' }])
  })

  it('regroupe plusieurs run rapprochés en une seule écriture', async () => {
    const s = new MemoryFileStore()
    const db = await open(s)
    const before = s.atomicWrites
    for (let i = 0; i < 5; i++) db.run("insert into project(id,name,created_at,updated_at) values(?,?,1,1)", [`p${i}`, 'x'])
    await db.flush()
    expect(s.atomicWrites - before).toBe(1)
  })

  it('un échec d’écriture laisse l’ancien fichier intact et remonte par flush', async () => {
    const s = new MemoryFileStore()
    const db = await open(s)
    await db.flush()
    const original = await s.read('atelier.sqlite')
    db.run("insert into project(id,name,created_at,updated_at) values('p','x',1,1)")
    s.failAtomic = new Error('disque plein')
    await expect(db.flush()).rejects.toThrow('disque plein')
    expect(await s.read('atelier.sqlite')).toEqual(original)
  })

  it('rouvrir une base existante n’écrase rien', async () => {
    const s = new MemoryFileStore()
    const db = await open(s)
    db.run("insert into project(id,name,created_at,updated_at) values('p','x',1,1)")
    await db.flush()
    const writes = s.atomicWrites
    await open(s)
    expect(s.atomicWrites).toBe(writes)
  })
})

describe('AtelierDb — erreurs d’écriture différées', () => {
  it('signale via onError un échec survenu pendant l’écriture débouncée', async () => {
    const s = new MemoryFileStore()
    const errors: Error[] = []
    const db = await AtelierDb.open(s, { wasmBinary: wasmBinary.buffer.slice(wasmBinary.byteOffset, wasmBinary.byteOffset + wasmBinary.byteLength) as ArrayBuffer, onError: e => errors.push(e) })
    s.failAtomic = new Error('permission révoquée')
    db.run("insert into project(id,name,created_at,updated_at) values('p','x',1,1)")
    await new Promise(r => setTimeout(r, 450))
    expect(errors.map(e => e.message)).toEqual(['permission révoquée'])
    // les données restent en mémoire : une écriture ultérieure réussie les persiste
    s.failAtomic = null
    await db.flush()
    expect((await open(s)).all('select id from project')).toEqual([{ id: 'p' }])
  })
})
