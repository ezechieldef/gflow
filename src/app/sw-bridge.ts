import type { AppToSw, SwToApp } from '../messaging/protocol'
import type { SwBridge } from './services/generation-service'

export const chromeBridge: SwBridge = {
  send: (m: AppToSw) => void chrome.runtime.sendMessage(m).catch(() => {}),
  onMessage: cb => chrome.runtime.onMessage.addListener((m: SwToApp) => {
    if (m?.t === 'state' || m?.t === 'result') void cb(m)
    return false
  }),
}
