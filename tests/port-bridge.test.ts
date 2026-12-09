import { describe, it, expect, vi } from 'vitest'
import { createPortBridge, type PortLike } from '../src/app/port-bridge'

function fakePort() {
  const msgL: Array<(m: unknown) => void> = []
  const discL: Array<() => void> = []
  const port = {
    sent: [] as unknown[],
    postMessage(m: unknown) { this.sent.push(m) },
    onMessage: { addListener: (l: (m: unknown) => void) => void msgL.push(l) },
    onDisconnect: { addListener: (l: () => void) => void discL.push(l) },
    emit: (m: unknown) => msgL.forEach(l => l(m)),
    drop: () => discL.forEach(l => l()),
  }
  return port as typeof port & PortLike
}

describe('port bridge', () => {
  it('envoie les messages sur le port et relaie state/result', () => {
    const p = fakePort()
    const b = createPortBridge(() => p)
    const got: unknown[] = []
    b.onMessage(m => void got.push(m))
    b.send({ t: 'resume' })
    expect(p.sent).toEqual([{ t: 'resume' }])
    p.emit({ t: 'state', current: null, queued: [], paused: false })
    p.emit({ t: 'autre' })
    expect(got).toEqual([{ t: 'state', current: null, queued: [], paused: false }])
  })

  it('se reconnecte après une coupure et redemande état et résultats en attente', () => {
    vi.useFakeTimers()
    const first = fakePort(), second = fakePort()
    const queue = [first, second]
    const b = createPortBridge(() => queue.shift()!, 100)
    const got: unknown[] = []
    b.onMessage(m => void got.push(m))
    first.drop()
    expect(second.sent).toEqual([])
    vi.advanceTimersByTime(150)
    expect(second.sent).toEqual([{ t: 'claim-pending' }, { t: 'state?' }])
    second.emit({ t: 'result', generationId: 'g', ok: false, code: 'refus', message: 'x' })
    expect(got).toHaveLength(1)
    b.send({ t: 'resume' })
    expect(second.sent.at(-1)).toEqual({ t: 'resume' })
    vi.useRealTimers()
  })
})
