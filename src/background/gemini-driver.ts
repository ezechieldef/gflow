import type { CsToSw, GenTask, RunResult, SwToCs } from '../messaging/protocol'

/** Adresse de Gemini pour le n-ième compte Google connecté (0 = premier, 1 = deuxième…). */
export const geminiUrl = (accountIndex = 0) => `https://gemini.google.com/u/${Number.isInteger(accountIndex) && accountIndex >= 0 ? accountIndex : 0}/app`

export interface DriverEnv {
  createTab(url: string): Promise<number>
  removeTab(id: number): Promise<void>
  sendToTab(id: number, msg: SwToCs): Promise<void>
  onMessage: {
    add(l: (m: CsToSw, sender: { tab?: { id?: number } }) => void): void
    remove(l: (m: CsToSw, sender: { tab?: { id?: number } }) => void): void
  }
  /** Télécharge le média (le service worker n'est pas soumis au CORS grâce aux host_permissions). */
  fetchMedia(url: string): Promise<{ mime: string; b64: string }>
  readyTimeoutMs?: number
}

export function createDriver(env: DriverEnv) {
  return {
    /** Pilote un onglet Gemini neuf pour une tâche. L'onglet reste ouvert en cas d'échec. */
    async runTask(task: GenTask, signal: AbortSignal): Promise<RunResult> {
      let tabId: number | null = null
      const inbox: CsToSw[] = []
      let wake: (() => void) | null = null
      const listener = (m: CsToSw, sender: { tab?: { id?: number } }) => {
        if (tabId === null || sender.tab?.id !== tabId) return
        inbox.push(m)
        wake?.()
      }
      env.onMessage.add(listener)

      const next = (until: number): Promise<CsToSw | 'timeout' | 'abort'> =>
        new Promise(resolve => {
          const finish = (v: CsToSw | 'timeout' | 'abort') => {
            clearTimeout(timer)
            signal.removeEventListener('abort', onAbort)
            wake = null
            resolve(v)
          }
          const onAbort = () => finish('abort')
          const timer = setTimeout(() => finish('timeout'), Math.max(0, until - Date.now()))
          const take = () => { const m = inbox.shift(); if (m) finish(m) }
          signal.addEventListener('abort', onAbort, { once: true })
          wake = take
          if (signal.aborted) return finish('abort')
          take()
        })

      const close = async () => { if (tabId !== null) await env.removeTab(tabId).catch(() => {}) }
      try {
        tabId = await env.createTab(geminiUrl(task.accountIndex))
        const readyUntil = Date.now() + (env.readyTimeoutMs ?? 60_000)
        for (;;) {
          const m = await next(readyUntil)
          if (m === 'abort') { await close(); return { ok: false, code: 'annulée', message: 'Génération annulée.' } }
          if (m === 'timeout') return { ok: false, code: 'interface', message: 'Interface Gemini non reconnue : la page ne s’est pas préparée à temps (connecté à Google ?).' }
          if (m.t === 'ready') break
        }
        await env.sendToTab(tabId, { t: 'run', task })
        const until = Date.now() + task.timeoutMs
        for (;;) {
          const m = await next(until)
          if (m === 'abort') { await close(); return { ok: false, code: 'annulée', message: 'Génération annulée.' } }
          if (m === 'timeout') return { ok: false, code: 'timeout', message: 'Délai dépassé : Gemini n’a pas rendu de résultat.' }
          if (m.t === 'done') {
            try {
              const media = await env.fetchMedia(m.mediaUrl)
              if (!task.keepTabOpen) await close()
              return { ok: true, ...media, geminiUrl: m.geminiUrl }
            } catch (e) {
              return { ok: false, code: 'interface', message: `Média généré mais téléchargement impossible : ${(e as Error).message}` }
            }
          }
          if (m.t === 'error') return { ok: false, code: m.code, message: m.message }
        }
      } finally {
        env.onMessage.remove(listener)
      }
    },
  }
}
