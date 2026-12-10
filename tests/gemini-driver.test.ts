import { describe, it, expect } from 'vitest'
import { createDriver, type DriverEnv } from '../src/background/gemini-driver'
import type { CsToSw, GenTask } from '../src/messaging/protocol'

const task = (over: Partial<GenTask> = {}): GenTask => ({ generationId: 'g', kind: 'image', prompt: 'p', ratio: '16:9', files: [], timeoutMs: 200, keepTabOpen: false, ...over })

function fakeEnv(script: (emit: (m: CsToSw) => void, sent: any[]) => void, failFetch = false) {
  const fetched: string[] = []
  const listeners = new Set<(m: CsToSw, s: { tab?: { id?: number } }) => void>()
  const sent: any[] = [], removed: number[] = [], created: string[] = []
  const emit = (m: CsToSw) => [...listeners].forEach(l => l(m, { tab: { id: 7 } }))
  const env: DriverEnv = {
    createTab: async url => { created.push(url); setTimeout(() => script(emit, sent), 0); return 7 },
    removeTab: async id => { removed.push(id) },
    sendToTab: async (_id, msg) => { sent.push(msg); setTimeout(() => script(emit, sent), 0) },
    onMessage: { add: l => listeners.add(l), remove: l => listeners.delete(l) },
    fetchMedia: async url => { if (failFetch) throw new Error('HTTP 403'); fetched.push(url); return { mime: 'image/png', b64: 'AA==' } },
    readyTimeoutMs: 100,
  }
  return { env, sent, removed, created, fetched }
}

describe('gemini-driver', () => {
  it('succès : ready → run → done, onglet fermé', async () => {
    const f = fakeEnv((emit, sent) => {
      if (sent.length === 0) emit({ t: 'ready' })
      else emit({ t: 'done', mediaUrl: 'https://lh3.google.com/gg-dl/x', geminiUrl: 'https://gemini.google.com/app/abc' })
    })
    const r = await createDriver(f.env).runTask(task(), new AbortController().signal)
    expect(r).toEqual({ ok: true, mime: 'image/png', b64: 'AA==', geminiUrl: 'https://gemini.google.com/app/abc' })
    expect(f.fetched).toEqual(['https://lh3.google.com/gg-dl/x'])
    expect(f.created).toEqual(['https://gemini.google.com/u/0/app'])
    expect(f.sent[0]).toMatchObject({ t: 'run' })
    expect(f.removed).toEqual([7])
  })
  it('keepTabOpen laisse l’onglet ouvert même en succès', async () => {
    const f = fakeEnv((emit, sent) => (sent.length === 0 ? emit({ t: 'ready' }) : emit({ t: 'done', mediaUrl: 'https://lh3.google.com/gg-dl/x' })))
    await createDriver(f.env).runTask(task({ keepTabOpen: true }), new AbortController().signal)
    expect(f.removed).toEqual([])
  })
  it('erreur de l’interface : message propagé, onglet laissé ouvert', async () => {
    const f = fakeEnv((emit, sent) => (sent.length === 0 ? emit({ t: 'ready' }) : emit({ t: 'error', code: 'refus', message: 'Gemini a refusé : x' })))
    const r = await createDriver(f.env).runTask(task(), new AbortController().signal)
    expect(r).toEqual({ ok: false, code: 'refus', message: 'Gemini a refusé : x' })
    expect(f.removed).toEqual([])
  })
  it('jamais prêt → interface', async () => {
    const f = fakeEnv(() => {})
    const r = await createDriver(f.env).runTask(task(), new AbortController().signal)
    expect(r).toMatchObject({ ok: false, code: 'interface' })
    expect(f.removed).toEqual([])
  })
  it('pas de résultat avant timeoutMs → timeout', async () => {
    const f = fakeEnv((emit, sent) => { if (sent.length === 0) emit({ t: 'ready' }) })
    const r = await createDriver(f.env).runTask(task({ timeoutMs: 50 }), new AbortController().signal)
    expect(r).toMatchObject({ ok: false, code: 'timeout' })
  })
  it('abort → annulée et onglet fermé', async () => {
    const f = fakeEnv((emit, sent) => { if (sent.length === 0) emit({ t: 'ready' }) })
    const ac = new AbortController()
    const p = createDriver(f.env).runTask(task({ timeoutMs: 5000 }), ac.signal)
    setTimeout(() => ac.abort(), 30)
    expect(await p).toMatchObject({ ok: false, code: 'annulée' })
    expect(f.removed).toEqual([7])
  })
  it('téléchargement du média impossible → erreur lisible, onglet laissé ouvert', async () => {
    const f = fakeEnv((emit, sent) => (sent.length === 0 ? emit({ t: 'ready' }) : emit({ t: 'done', mediaUrl: 'https://lh3.google.com/gg-dl/x' })), true)
    const r = await createDriver(f.env).runTask(task(), new AbortController().signal)
    expect(r).toMatchObject({ ok: false, code: 'interface' })
    expect((r as any).message).toContain('HTTP 403')
    expect(f.removed).toEqual([])
  })
})

describe('adresse Gemini selon le compte', () => {
  it('ouvre /u/<n>/app', async () => {
    const { geminiUrl } = await import('../src/background/gemini-driver')
    expect(geminiUrl()).toBe('https://gemini.google.com/u/0/app')
    expect(geminiUrl(1)).toBe('https://gemini.google.com/u/1/app')
    expect(geminiUrl(-1)).toBe('https://gemini.google.com/u/0/app')
    expect(geminiUrl(1.5)).toBe('https://gemini.google.com/u/0/app')
  })
})
