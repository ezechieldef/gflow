import type { AppToSw, SwToApp } from '../messaging/protocol'
import { createPortBridge } from './port-bridge'
import type { SwBridge } from './services/generation-service'

export const chromeBridge: SwBridge = {
  send: (m: AppToSw) => void chrome.runtime.sendMessage(m).catch(() => {}),
  onMessage: cb => chrome.runtime.onMessage.addListener((m: SwToApp) => {
    if (m?.t === 'state' || m?.t === 'result') void cb(m)
    return false
  }),
}

/** Dans l'extension : messages runtime. Dans un onglet normal sur localhost (`?ext=<id>`, ensuite mémorisé) : port externe vers l'extension. */
export function selectBridge(): SwBridge {
  if (location.protocol === 'chrome-extension:') return chromeBridge
  // L'identifiant est mémorisé : les rechargements et les liens sans `?ext=` continuent de marcher.
  const id = new URLSearchParams(location.search).get('ext') ?? localStorage.getItem('atelier-ext')
  if (id) localStorage.setItem('atelier-ext', id)
  if (!id) throw new Error("Page de test : ajoutez ?ext=<identifiant de l'extension> à l'adresse.")
  return createPortBridge(() => chrome.runtime.connect(id, { name: 'atelier-app' }))
}
