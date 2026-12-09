import { describe, it, expect, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { AtelierDb } from '../src/storage/db'
import { MemoryFileStore } from '../src/storage/file-store'
import { Repos } from '../src/storage/repos'

const w = readFileSync(createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm'))
const wasmBinary = w.buffer.slice(w.byteOffset, w.byteOffset + w.byteLength) as ArrayBuffer
const png = new Uint8Array([137, 80, 78, 71])

let files: MemoryFileStore, repos: Repos
beforeEach(async () => {
  files = new MemoryFileStore()
  repos = new Repos(await AtelierDb.open(files, { wasmBinary }), files)
})

const img = (projectId: string, extra = {}) =>
  repos.addAsset({ projectId, type: 'image', mime: 'image/png', origin: 'generation', ext: 'png', ...extra }, png)

describe('projets et ids', () => {
  it('ids uniques', () => {
    const a = repos.createProject('A'), b = repos.createProject('A')
    expect(a.id).not.toBe(b.id)
    expect(repos.listProjects()).toHaveLength(2)
  })
})

describe('assets', () => {
  it('écrit le fichier sous generations/ ou imports/', async () => {
    const p = repos.createProject('P')
    const g = await img(p.id)
    const i = await repos.addAsset({ projectId: p.id, type: 'image', mime: 'image/png', origin: 'import', ext: 'png' }, png)
    expect(g.path).toBe(`projects/${p.id}/generations/${g.id}.png`)
    expect(i.path).toBe(`projects/${p.id}/imports/${i.id}.png`)
    expect(await files.exists(g.path)).toBe(true)
  })
})

describe('versions de personnage', () => {
  it('deux images → 2 lignes, la courante est la dernière, revert rétablit sans supprimer', async () => {
    const p = repos.createProject('P'), c = repos.createCharacter(p.id, 'Sandrine')
    const a1 = await img(p.id), a2 = await img(p.id)
    repos.setCharacterImage(c.id, 'portrait', a1.id)
    repos.setCharacterImage(c.id, 'portrait', a2.id)
    expect(repos.listCharacterImages(c.id, 'portrait')).toHaveLength(2)
    expect(repos.getCharacter(c.id)!.portraitAssetId).toBe(a2.id)
    const old = repos.listCharacterImages(c.id, 'portrait').find(x => x.assetId === a1.id)!
    repos.revertCharacterImage(c.id, 'portrait', old.id)
    expect(repos.getCharacter(c.id)!.portraitAssetId).toBe(a1.id)
    expect(repos.listCharacterImages(c.id, 'portrait')).toHaveLength(2)
  })
  it('nextImageIndex compte les versions', async () => {
    const p = repos.createProject('P'), c = repos.createCharacter(p.id, 'S')
    expect(repos.nextImageIndex(c.id, 'body')).toBe(1)
    repos.setCharacterImage(c.id, 'body', (await img(p.id)).id)
    expect(repos.nextImageIndex(c.id, 'body')).toBe(2)
  })
  it('un nom avec / et : ne casse pas le chemin du fichier', async () => {
    const p = repos.createProject('P'), c = repos.createCharacter(p.id, 'A/B:C')
    const a = await img(p.id, { folder: `characters/${c.id}`, fileName: 'portrait-1.png' })
    expect(a.path).toBe(`projects/${p.id}/characters/${c.id}/portrait-1.png`)
  })
})

describe('générations', () => {
  it('listPromptHistory ne renvoie que celles ciblant ce personnage', () => {
    const p = repos.createProject('P'), c1 = repos.createCharacter(p.id, 'A'), c2 = repos.createCharacter(p.id, 'B')
    const base = { projectId: p.id, type: 'image' as const, prompt: 'x', finalPrompt: 'x', settings: { ratio: '9:16' as const } }
    repos.createGeneration({ ...base, targetCharacterId: c1.id, targetKind: 'portrait' }, [])
    repos.createGeneration({ ...base, targetCharacterId: c2.id, targetKind: 'body' }, [])
    repos.createGeneration(base, [])
    expect(repos.listPromptHistory(c1.id)).toHaveLength(1)
    expect(repos.listGenerations(p.id)).toHaveLength(3)
  })
  it('conserve l’ordre des ingrédients et le statut initial', () => {
    const p = repos.createProject('P')
    const g = repos.createGeneration(
      { projectId: p.id, type: 'video', prompt: 'x', finalPrompt: 'y', settings: { ratio: '16:9' } },
      [{ type: 'asset', refId: 'a' }, { type: 'character', refId: 'c' }],
    )
    expect(g.status).toBe('en_attente')
    expect(repos.listIngredients(g.id).map(i => i.refId)).toEqual(['a', 'c'])
    repos.updateGeneration(g.id, { status: 'échec', error: 'refus' })
    expect(repos.getGeneration(g.id)).toMatchObject({ status: 'échec', error: 'refus' })
  })
})

describe('usages', () => {
  it('assetUsages liste personnage, storyboard et génération', async () => {
    const p = repos.createProject('P')
    const a = await img(p.id)
    const c = repos.createCharacter(p.id, 'Sandrine')
    repos.setCharacterImage(c.id, 'portrait', a.id)
    const board = repos.editing.createStoryboard(p.id, 'Cour')
    const step = repos.editing.addStep(board)
    repos.editing.updateStep(step, { name: 'Plan', prompt: '', duration: null, ingredients: [{ type: 'image', refId: a.id }] })
    const g = repos.createGeneration({ projectId: p.id, type: 'video', prompt: '', finalPrompt: '', settings: { ratio: '16:9' } }, [{ type: 'asset', refId: a.id }])
    const kinds = repos.assetUsages(a.id).map(u => `${u.kind}:${u.id}`).sort()
    expect(kinds).toEqual([`character:${c.id}`, `generation:${g.id}`, `storyboard:${board}`].sort())
  })
})
