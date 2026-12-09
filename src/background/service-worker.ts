import { GenQueue, type PersistedState } from './queue'
import { createDriver, type DriverEnv } from './gemini-driver'
import { toB64 } from '../messaging/bytes'
import { dropPending, listPending, putPending } from './pending-media'
import { swGet, swPut } from './sw-store'
import type { AppToSw, CsToSw, SwToApp, SwToCs } from '../messaging/protocol'

const APP_URL = chrome.runtime.getURL('app.html')

chrome.action.onClicked.addListener(async () => {
  const [existing] = await chrome.tabs.query({ url: APP_URL })
  if (existing?.id !== undefined) {
    await chrome.tabs.update(existing.id, { active: true })
    if (existing.windowId !== undefined) await chrome.windows.update(existing.windowId, { focused: true })
  } else {
    await chrome.tabs.create({ url: APP_URL })
  }
})

// Pages hors extension (test sur localhost) connectées par port : elles reçoivent aussi les messages.
const externalPorts = new Set<chrome.runtime.Port>()

const toApp = async (m: SwToApp) => {
  for (const p of externalPorts) { try { p.postMessage(m) } catch { externalPorts.delete(p) } }
  await chrome.runtime.sendMessage(m).catch(() => {})
}

const driverEnv: DriverEnv = {
  createTab: async url => (await chrome.tabs.create({ url, active: false })).id!,
  removeTab: id => chrome.tabs.remove(id),
  sendToTab: async (id, msg: SwToCs) => { await chrome.tabs.sendMessage(id, msg) },
  fetchMedia: async url => {
    const res = await fetch(url, { credentials: 'include' })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const blob = await res.blob()
    return { mime: blob.type || (new URL(url).pathname.endsWith('.mp4') ? 'video/mp4' : 'image/png'), b64: toB64(new Uint8Array(await blob.arrayBuffer())) }
  },
  onMessage: (() => {
    const map = new Map<Function, Parameters<typeof chrome.runtime.onMessage.addListener>[0]>()
    return {
      add(l) {
        const w = (m: unknown, sender: chrome.runtime.MessageSender) => { l(m as CsToSw, sender); return false }
        map.set(l, w)
        chrome.runtime.onMessage.addListener(w)
      },
      remove(l) {
        const w = map.get(l)
        if (w) chrome.runtime.onMessage.removeListener(w)
        map.delete(l)
      },
    }
  })(),
}
const driver = createDriver(driverEnv)

const queue = new GenQueue({
  runTask: (task, signal) => driver.runTask(task, signal),
  async onResult(task, result) {
    // Le résultat est conservé jusqu'à l'ack de l'app (elle peut être fermée).
    const pending = { generationId: task.generationId, result }
    await putPending(pending)
    await toApp({ t: 'result', generationId: task.generationId, ...result })
  },
  persist: s => swPut('state', 'queue', s),
  onChange: () => void toApp({ t: 'state', ...queue.snapshot() }),
})

// Reprise après redémarrage du service worker (MV3 le coupe après ~30 s d'inactivité).
const restored = swGet<PersistedState>('state', 'queue').then(s => { if (s) queue.restore(s) })

// Garde le worker en vie pendant les longues générations.
chrome.alarms.create('keepalive', { periodInMinutes: 0.5 })
chrome.alarms.onAlarm.addListener(() => {})

async function handleAppMessage(msg: AppToSw) {
  await restored
  switch (msg?.t) {
    case 'enqueue': queue.enqueue(msg.task); break
    case 'cancel': queue.cancel(msg.generationId); break
    case 'resume': queue.resume(); break
    case 'state?': await toApp({ t: 'state', ...queue.snapshot() }); break
    case 'ack': await dropPending(msg.generationId); break
    case 'claim-pending':
      for (const p of await listPending()) await toApp({ t: 'result', generationId: p.generationId, ...p.result })
      await toApp({ t: 'state', ...queue.snapshot() })
      break
  }
}

chrome.runtime.onMessage.addListener((msg: AppToSw) => {
  void handleAppMessage(msg)
  return false
})

chrome.runtime.onConnectExternal.addListener(port => {
  externalPorts.add(port)
  port.onMessage.addListener(m => void handleAppMessage(m as AppToSw))
  port.onDisconnect.addListener(() => externalPorts.delete(port))
})
