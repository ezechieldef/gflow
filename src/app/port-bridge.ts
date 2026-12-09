import type { AppToSw, SwToApp } from '../messaging/protocol'
import type { SwBridge } from './services/generation-service'

export interface PortLike {
  postMessage(m: unknown): void
  onMessage: { addListener(l: (m: unknown) => void): void }
  onDisconnect: { addListener(l: () => void): void }
}

/** Pont par port long-lived, pour une page hors extension (test sur localhost). Se reconnecte si le service worker redémarre. */
export function createPortBridge(connect: () => PortLike, retryMs = 1000): SwBridge {
  const listeners: Array<(m: SwToApp) => void | Promise<void>> = []
  let port: PortLike | null = null

  function open(resync: boolean) {
    const p = connect()
    port = p
    p.onMessage.addListener(m => {
      const msg = m as SwToApp
      if (msg?.t === 'state' || msg?.t === 'result') listeners.forEach(l => void l(msg))
    })
    p.onDisconnect.addListener(() => {
      if (port === p) port = null
      setTimeout(() => open(true), retryMs)
    })
    if (resync) {
      p.postMessage({ t: 'claim-pending' })
      p.postMessage({ t: 'state?' })
    }
  }
  open(false)

  return {
    send: (m: AppToSw) => port?.postMessage(m),
    onMessage: cb => void listeners.push(cb),
  }
}
