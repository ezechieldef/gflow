import type { GenTask, QueueState, RunResult } from '../messaging/protocol'

export interface PersistedState { current: GenTask | null; queued: GenTask[]; paused: boolean }

export interface QueueDeps {
  runTask(task: GenTask, signal: AbortSignal): Promise<RunResult>
  onResult(task: GenTask, result: RunResult): void | Promise<void>
  persist(state: PersistedState): void | Promise<void>
  onChange?(): void
}

/** File de génération : une seule tâche active à la fois ; pause globale sur quota. */
export class GenQueue {
  private queued: GenTask[] = []
  private current: GenTask | null = null
  private abort: AbortController | null = null
  private paused = false

  constructor(private deps: QueueDeps) {}

  snapshot(): QueueState {
    return { current: this.current?.generationId ?? null, queued: this.queued.map(t => t.generationId), paused: this.paused }
  }

  private has(id: string) {
    return this.current?.generationId === id || this.queued.some(t => t.generationId === id)
  }

  enqueue(task: GenTask) {
    if (this.has(task.generationId)) return
    this.queued.push(task)
    this.changed()
    this.pump()
  }

  cancel(id: string) {
    if (this.current?.generationId === id) {
      this.abort?.abort()
      return
    }
    const i = this.queued.findIndex(t => t.generationId === id)
    if (i < 0) return
    const [t] = this.queued.splice(i, 1)
    this.changed()
    void this.deps.onResult(t, { ok: false, code: 'annulée', message: 'Génération annulée.' })
  }

  resume() {
    this.paused = false
    this.changed()
    this.pump()
  }

  /** Reprise après redémarrage du service worker : la tâche en cours repart, une seule fois. */
  restore(state: PersistedState) {
    if (this.current || this.queued.length) return
    this.paused = state.paused
    this.queued = [...(state.current ? [state.current] : []), ...state.queued]
    this.changed()
    this.pump()
  }

  private changed() {
    void this.deps.persist({ current: this.current, queued: [...this.queued], paused: this.paused })
    this.deps.onChange?.()
  }

  private pump() {
    if (this.current || this.paused || this.queued.length === 0) return
    const task = this.queued.shift()!
    this.current = task
    this.abort = new AbortController()
    this.changed()
    this.deps.runTask(task, this.abort.signal).then(
      r => this.finish(task, r),
      e => this.finish(task, { ok: false, code: 'interface', message: String((e as Error)?.message ?? e) }),
    )
  }

  private async finish(task: GenTask, result: RunResult) {
    this.current = null
    this.abort = null
    if (!result.ok && result.code === 'quota') {
      this.paused = true
      this.queued.unshift(task)
      this.changed()
      return
    }
    this.changed()
    try {
      await this.deps.onResult(task, result)
    } finally {
      this.pump()
    }
  }
}
