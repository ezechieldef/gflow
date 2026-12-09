import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { AtelierDb } from '../src/storage/db'
import { MemoryFileStore } from '../src/storage/file-store'

const wasmBinary = readFileSync(createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm'))
const open = (s: MemoryFileStore) => AtelierDb.open(s, { wasmBinary: wasmBinary.buffer.slice(wasmBinary.byteOffset, wasmBinary.byteOffset + wasmBinary.byteLength) as ArrayBuffer })

describe('AtelierDb', () => {
  it('crée atelier.sqlite et les tables sur un dossier vide', async () => {
    const s = new MemoryFileStore()
    const db = await open(s)
    const names = db.all<{ name: string }>("select name from sqlite_master where type='table' order by name").map(r => r.name)
    for (const t of ['asset', 'character', 'character_image', 'generation', 'generation_ingredient', 'project', 'storyboard', 'storyboard_step', 'storyboard_step_ingredient', 'montage', 'montage_clip'])
      expect(names).toContain(t)
    expect(names).not.toContain('scene')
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

it('migre une base v1, supprime les scènes et conserve les médias et références valides', async () => {
  const { default: initSqlJs } = await import('sql.js')
  const binary = wasmBinary.buffer.slice(wasmBinary.byteOffset, wasmBinary.byteOffset + wasmBinary.byteLength) as ArrayBuffer
  const SQL = await initSqlJs({ wasmBinary: binary })
  const legacy = new SQL.Database()
  legacy.run(`
    pragma user_version=1;
    create table scene (id text, asset_id text);
    create table generation (id text, asset_id text);
    create table generation_ingredient (generation_id text, type text check(type in ('scene','asset','character')), ref_id text, position integer);
    create table asset (id text, project_id text, type text, path text, mime text, width integer, height integer, duration real,
      origin text check(origin in ('import','generation')), created_at integer, deleted_at integer);
    create index idx_asset_project on asset(project_id);
    insert into asset values ('a','p','video','projects/p/imports/a.webm','video/webm',720,1280,8,'import',10,null);
    insert into scene values ('s','a');
    insert into generation values ('g','a');
    insert into generation_ingredient values ('g','scene','s',0),('g','asset','a',1),('g','character','c',2);
  `)
  const files = new MemoryFileStore()
  await files.write('projects/p/imports/a.webm', new Uint8Array([1, 2, 3]))
  await files.write('atelier.sqlite', legacy.export())
  legacy.close()

  const db = await open(files)
  expect(db.all('pragma user_version')).toEqual([{ user_version: 3 }])
  expect(db.all("select name from sqlite_master where name='scene'")).toEqual([])
  expect(db.all('select type,ref_id from generation_ingredient order by position')).toEqual([{ type: 'asset', ref_id: 'a' }, { type: 'character', ref_id: 'c' }])
  expect(db.all('select asset_id, storyboard_step_id from generation')).toEqual([{ asset_id: 'a', storyboard_step_id: null }])
  expect(db.all('select origin,duration from asset')).toEqual([{ origin: 'import', duration: 8 }])
  expect(await files.read('projects/p/imports/a.webm')).toEqual(new Uint8Array([1, 2, 3]))
  expect(() => db.run("insert into generation_ingredient values ('g','scene','s',0)")).toThrow()
  expect(() => db.run("update asset set origin='montage' where id='a'")).not.toThrow()
  await db.close()
})
