import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { AtelierDb } from '../src/storage/db'
import { MemoryFileStore } from '../src/storage/file-store'
import { Repos } from '../src/storage/repos'
import { routes } from '../src/app/router'
import { useWorkspace } from '../src/app/stores/workspace'
import { useTasks } from '../src/app/stores/tasks'
import { GenerationService, type SwBridge } from '../src/app/services/generation-service'
import type { AppToSw, SwToApp } from '../src/messaging/protocol'

const w = readFileSync(createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm'))
export const wasmBinary = w.buffer.slice(w.byteOffset, w.byteOffset + w.byteLength) as ArrayBuffer
export const PNG = new Uint8Array([137, 80, 78, 71])

export async function setupApp(path = '/') {
  const files = new MemoryFileStore()
  const repos = new Repos(await AtelierDb.open(files, { wasmBinary }), files)
  const pinia = createPinia()
  setActivePinia(pinia)
  const ws = useWorkspace()
  ws.repos = repos
  ws.files = files
  ws.status = 'ready'
  const sent: AppToSw[] = []
  let receive: (m: SwToApp) => Promise<void> | void = () => {}
  const bridge: SwBridge = { send: m => { sent.push(m) }, onMessage: cb => { receive = cb } }
  const service = new GenerationService(repos, bridge, { probe: async () => ({ width: 100, height: 100 }) })
  service.start()
  useTasks().inject(service)
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push(path)
  await router.isReady()
  return { files, repos, pinia, router, sent, service, receive: (m: SwToApp) => receive(m), plugins: [pinia, router] as const }
}
export const flush = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r, 0)) }
