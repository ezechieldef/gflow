import { describe, it, expect, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { AtelierDb } from '../src/storage/db'
import { MemoryFileStore } from '../src/storage/file-store'
import { Repos } from '../src/storage/repos'
import { GenerationService, type SwBridge } from '../src/app/services/generation-service'
import type { AppToSw, SwToApp } from '../src/messaging/protocol'

const w = readFileSync(createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm'))
const wasmBinary = w.buffer.slice(w.byteOffset, w.byteOffset + w.byteLength) as ArrayBuffer
const png = new Uint8Array([137, 80, 78, 71])

let files: MemoryFileStore, repos: Repos, sent: AppToSw[], svc: GenerationService, receive: (m: SwToApp) => Promise<void>
let pid: string
beforeEach(async () => {
  files = new MemoryFileStore()
  repos = new Repos(await AtelierDb.open(files, { wasmBinary }), files)
  sent = []
  const bridge: SwBridge = { send: m => { sent.push(m) }, onMessage: cb => { receive = async m => cb(m) } }
  svc = new GenerationService(repos, bridge, { probe: async () => ({ width: 1080, height: 1920 }) })
  svc.start()
  pid = repos.createProject('P').id
})
const base = () => ({ projectId: pid, text: 'Elle marche', kind: 'image' as const, ratio: '9:16' as const, ingredients: [] })
const okResult = (generationId: string): SwToApp => ({ t: 'result', generationId, ok: true, mime: 'image/png', b64: 'iVBORw==' })

describe('GenerationService', () => {
  it('start demande les résultats en attente', () => {
    expect(sent).toContainEqual({ t: 'claim-pending' })
  })
  it('submit crée la génération en_attente et envoie la tâche', async () => {
    const id = await svc.submit(base())
    expect(repos.getGeneration(id)!.status).toBe('en_attente')
    const enq = sent.find(m => m.t === 'enqueue') as Extract<AppToSw, { t: 'enqueue' }>
    expect(enq.task.generationId).toBe(id)
    expect(enq.task.prompt).toContain('Génère une image 9:16')
  })
  it('succès → terminée, asset créé, fichier écrit, ack envoyé', async () => {
    const id = await svc.submit(base())
    await receive(okResult(id))
    const g = repos.getGeneration(id)!
    expect(g.status).toBe('terminée')
    const a = repos.getAsset(g.assetId!)!
    expect(a.path).toBe(`projects/${pid}/generations/${a.id}.png`)
    expect(await files.exists(a.path)).toBe(true)
    expect(a).toMatchObject({ width: 1080, height: 1920, origin: 'generation' })
    expect(sent).toContainEqual({ t: 'ack', generationId: id })
  })
  it('succès avec cible portrait → nouvelle version courante sous characters/', async () => {
    const c = repos.createCharacter(pid, 'A/B:C')
    const id = await svc.submit({ ...base(), target: { characterId: c.id, kind: 'portrait' } })
    await receive(okResult(id))
    const ch = repos.getCharacter(c.id)!
    const a = repos.getAsset(ch.portraitAssetId!)!
    expect(a.path).toBe(`projects/${pid}/characters/${c.id}/portrait-1.png`)
  })
  it('échec → statut échec avec message ; annulée → annulée', async () => {
    const a = await svc.submit(base()), b = await svc.submit(base())
    await receive({ t: 'result', generationId: a, ok: false, code: 'refus', message: 'Gemini a refusé : x' })
    await receive({ t: 'result', generationId: b, ok: false, code: 'annulée', message: 'annulée' })
    expect(repos.getGeneration(a)).toMatchObject({ status: 'échec', error: 'Gemini a refusé : x' })
    expect(repos.getGeneration(b)!.status).toBe('annulée')
  })
  it('state : la tâche courante passe en_cours, pause visible', async () => {
    const id = await svc.submit(base())
    await receive({ t: 'state', current: id, queued: [], paused: false })
    expect(repos.getGeneration(id)!.status).toBe('en_cours')
    await receive({ t: 'state', current: null, queued: [id], paused: true })
    expect(repos.getGeneration(id)!.status).toBe('en_attente')
    expect(svc.paused).toBe(true)
  })
  it('ingrédient dont le fichier a disparu → submit refuse, aucune ligne créée', async () => {
    const asset = await repos.addAsset({ projectId: pid, type: 'image', mime: 'image/png', origin: 'import', ext: 'png' }, png)
    await files.remove(asset.path)
    await expect(svc.submit({ ...base(), ingredients: [{ type: 'asset', refId: asset.id }] })).rejects.toThrow(/introuvable/i)
    expect(repos.listGenerations(pid)).toHaveLength(0)
  })
  it('résultat pour une génération inconnue → ignoré, ack quand même', async () => {
    await expect(receive(okResult('fantome'))).resolves.toBeUndefined()
    expect(sent).toContainEqual({ t: 'ack', generationId: 'fantome' })
  })
  it('retry crée une nouvelle génération avec le même prompt final et les mêmes ingrédients', async () => {
    const c = repos.createCharacter(pid, 'S')
    const a = await repos.addAsset({ projectId: pid, type: 'image', mime: 'image/png', origin: 'import', ext: 'png' }, png)
    repos.setCharacterImage(c.id, 'portrait', a.id)
    const id = await svc.submit({ ...base(), ingredients: [{ type: 'character', refId: c.id }] })
    const id2 = await svc.retry(id)
    expect(id2).not.toBe(id)
    expect(repos.getGeneration(id2)!.finalPrompt).toBe(repos.getGeneration(id)!.finalPrompt)
    expect(repos.listIngredients(id2)).toEqual(repos.listIngredients(id))
  })
  it('prompt vide sans ingrédient → refusé', async () => {
    await expect(svc.submit({ ...base(), text: '  ' })).rejects.toThrow(/prompt/i)
  })

  describe('réconciliation au démarrage', () => {
    function oldGen(status: string) {
      const g = repos.createGeneration({ projectId: pid, type: 'image', prompt: 'p', finalPrompt: 'p', settings: { ratio: '9:16' } }, [])
      repos.db.run('update generation set created_at=1, status=? where id=?', [status, g.id])
      return g.id
    }
    it('une génération d\'une session précédente inconnue de la file passe en échec', async () => {
      const waiting = oldGen('en_attente'), running = oldGen('en_cours'), known = oldGen('en_attente')
      await receive({ t: 'state', current: null, queued: [known], paused: false })
      expect(repos.getGeneration(waiting)).toMatchObject({ status: 'échec' })
      expect(repos.getGeneration(waiting)!.error).toMatch(/interrompue/i)
      expect(repos.getGeneration(running)!.status).toBe('échec')
      expect(repos.getGeneration(known)!.status).toBe('en_attente')
    })
    it('une génération lancée pendant cette session n\'est pas touchée', async () => {
      const id = await svc.submit(base())
      await receive({ t: 'state', current: null, queued: [], paused: false })
      expect(repos.getGeneration(id)!.status).toBe('en_attente')
    })
    it('un résultat en attente arrivé avant l\'état gagne sur la réconciliation', async () => {
      const id = oldGen('en_cours')
      const done = receive(okResult(id))
      await receive({ t: 'state', current: null, queued: [], paused: false })
      await done
      expect(repos.getGeneration(id)!.status).toBe('terminée')
    })
  })
})

describe('discussion temporaire (réglage)', () => {
  it('est demandée par défaut, et plus quand l’utilisateur la désactive', async () => {
    await svc.submit(base())
    repos.temporaryChat = false
    expect(repos.temporaryChat).toBe(false)
    await svc.submit(base())
    const flags = sent.filter(m => m.t === 'enqueue').map(m => (m as Extract<AppToSw, { t: 'enqueue' }>).task.temporaryChat)
    expect(flags).toEqual([true, false])
  })
})

describe('compte Gemini (réglage)', () => {
  it('le numéro de compte est joint à chaque tâche', async () => {
    await svc.submit(base())
    repos.geminiAccount = 1
    await svc.submit(base())
    const idx = sent.filter(m => m.t === 'enqueue').map(m => (m as Extract<AppToSw, { t: 'enqueue' }>).task.accountIndex)
    expect(idx).toEqual([0, 1])
  })
})
