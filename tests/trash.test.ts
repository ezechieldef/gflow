import { describe, it, expect, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { AtelierDb } from '../src/storage/db'
import { MemoryFileStore } from '../src/storage/file-store'
import { Repos } from '../src/storage/repos'

const w = readFileSync(createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm'))
const wasmBinary = w.buffer.slice(w.byteOffset, w.byteOffset + w.byteLength) as ArrayBuffer
let files: MemoryFileStore, repos: Repos
beforeEach(async () => {
  files = new MemoryFileStore()
  repos = new Repos(await AtelierDb.open(files, { wasmBinary }), files)
})
const mk = async () => {
  const p = repos.createProject('P')
  const a = await repos.addAsset({ projectId: p.id, type: 'image', mime: 'image/png', origin: 'import', ext: 'png' }, new Uint8Array([1]))
  return { p, a }
}

describe('corbeille', () => {
  it('trashAsset déplace le fichier vers .corbeille et masque la ligne', async () => {
    const { p, a } = await mk()
    await repos.trashAsset(a.id)
    expect(await files.exists(a.path)).toBe(false)
    expect(await files.exists(`.corbeille/${a.path}`)).toBe(true)
    expect(repos.listAssets(p.id)).toHaveLength(0)
    expect(repos.listTrash(p.id)).toEqual([{ kind: 'asset', id: a.id, name: expect.any(String) }])
  })
  it('restore remet fichier et ligne', async () => {
    const { p, a } = await mk()
    await repos.trashAsset(a.id)
    await repos.restore('asset', a.id)
    expect(await files.exists(a.path)).toBe(true)
    expect(repos.listAssets(p.id)).toHaveLength(1)
    expect(repos.listTrash(p.id)).toHaveLength(0)
  })
  it('emptyTrash supprime réellement', async () => {
    const { p, a } = await mk()
    const c = repos.createCharacter(p.id, 'X')
    await repos.trashAsset(a.id)
    await repos.trash('character', c.id)
    await repos.emptyTrash()
    expect(await files.exists(`.corbeille/${a.path}`)).toBe(false)
    expect(repos.listTrash(p.id)).toHaveLength(0)
    expect(repos.getCharacter(c.id)).toBeNull()
  })
  it('trash d’un personnage le masque de la liste mais pas des autres', async () => {
    const { p } = await mk()
    const c1 = repos.createCharacter(p.id, 'A'), c2 = repos.createCharacter(p.id, 'B')
    await repos.trash('character', c1.id)
    expect(repos.listCharacters(p.id).map(c => c.id)).toEqual([c2.id])
  })
})
