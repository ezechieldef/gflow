import { describe, it, expect } from 'vitest'
import { GenQueue, type PersistedState } from '../src/background/queue'
import type { GenTask, RunResult } from '../src/messaging/protocol'

const task = (id: string): GenTask => ({ generationId: id, kind: 'image', prompt: id, ratio: '16:9', files: [], timeoutMs: 1000, keepTabOpen: false })
const ok: RunResult = { ok: true, mime: 'image/png', bytes: new ArrayBuffer(1) }

function harness() {
  const started: string[] = []
  const pending = new Map<string, (r: RunResult) => void>()
  const signals = new Map<string, AbortSignal>()
  const results: [string, RunResult][] = []
  let persisted: PersistedState | null = null
  const q = new GenQueue({
    runTask: (t, signal) => new Promise<RunResult>(res => {
      started.push(t.generationId); pending.set(t.generationId, res); signals.set(t.generationId, signal)
      signal.addEventListener('abort', () => res({ ok: false, code: 'annulée', message: 'annulée' }))
    }),
    onResult: (t, r) => { results.push([t.generationId, r]) },
    persist: s => { persisted = s },
  })
  return { q, started, finish: (id: string, r: RunResult = ok) => pending.get(id)!(r), signals, results, persisted: () => persisted }
}
const tick = () => new Promise(r => setTimeout(r, 0))

describe('GenQueue', () => {
  it('la 2e tâche ne démarre qu’après la fin de la 1re', async () => {
    const h = harness()
    h.q.enqueue(task('a')); h.q.enqueue(task('b'))
    expect(h.started).toEqual(['a'])
    h.finish('a'); await tick()
    expect(h.started).toEqual(['a', 'b'])
    expect(h.results.map(r => r[0])).toEqual(['a'])
  })
  it('cancel d’une tâche en attente la retire et notifie annulée', () => {
    const h = harness()
    h.q.enqueue(task('a')); h.q.enqueue(task('b'))
    h.q.cancel('b')
    expect(h.q.snapshot().queued).toEqual([])
    expect(h.results).toEqual([['b', { ok: false, code: 'annulée', message: expect.any(String) }]])
  })
  it('cancel de la tâche active déclenche l’abort', async () => {
    const h = harness()
    h.q.enqueue(task('a'))
    h.q.cancel('a'); await tick()
    expect(h.signals.get('a')!.aborted).toBe(true)
    expect(h.results[0][1]).toMatchObject({ ok: false, code: 'annulée' })
    expect(h.q.snapshot().current).toBeNull()
  })
  it('quota → pause, file intacte, resume relance la même tâche', async () => {
    const h = harness()
    h.q.enqueue(task('a')); h.q.enqueue(task('b'))
    h.finish('a', { ok: false, code: 'quota', message: 'quota' }); await tick()
    expect(h.q.snapshot()).toEqual({ current: null, queued: ['a', 'b'], paused: true })
    expect(h.results).toEqual([])
    expect(h.started).toEqual(['a'])
    h.q.resume()
    expect(h.started).toEqual(['a', 'a'])
  })
  it('redémarrage du SW : la tâche en cours repart une seule fois, sans doublon', () => {
    const h1 = harness()
    h1.q.enqueue(task('a')); h1.q.enqueue(task('b'))
    const saved = h1.persisted()!
    const h2 = harness()
    h2.q.restore(saved)
    expect(h2.started).toEqual(['a'])
    expect(h2.q.snapshot()).toEqual({ current: 'a', queued: ['b'], paused: false })
    h2.q.restore(saved) // un second restore ne duplique rien
    expect(h2.q.snapshot().queued).toEqual(['b'])
  })
  it('enqueue d’un id déjà présent est ignoré', () => {
    const h = harness()
    h.q.enqueue(task('a')); h.q.enqueue(task('a'))
    expect(h.q.snapshot()).toEqual({ current: 'a', queued: [], paused: false })
  })
})

import 'fake-indexeddb/auto'
import { putPending, listPending, dropPending } from '../src/background/pending-media'
import { swPut, swGet } from '../src/background/sw-store'

describe('stockage du service worker', () => {
  it('pending : put, list, drop', async () => {
    await putPending({ generationId: 'g1', result: ok })
    expect((await listPending()).map(p => p.generationId)).toEqual(['g1'])
    await dropPending('g1')
    expect(await listPending()).toEqual([])
  })
  it('state : put puis get', async () => {
    await swPut('state', 'queue', { paused: true })
    expect(await swGet('state', 'queue')).toEqual({ paused: true })
  })
})
