import { describe, it, expect } from 'vitest'
import { ratioBadge, probeMedia } from '../src/media/probe'

describe('ratioBadge', () => {
  it('9:16 demandé, 16:9 reçu → format-different', () => {
    expect(ratioBadge('9:16', { width: 1920, height: 1080 })).toBe('format-different')
  })
  it('9:16 demandé, ~9:16 reçu (tolérance) → ok', () => {
    expect(ratioBadge('9:16', { width: 1080, height: 1920 })).toBe('ok')
    expect(ratioBadge('16:9', { width: 1344, height: 768 })).toBe('ok')
  })
})

describe('probeMedia', () => {
  it('ne plante pas quand le décodage est indisponible', async () => {
    expect(await probeMedia(new Uint8Array([1, 2, 3]), 'image/png')).toEqual({})
  })
})
