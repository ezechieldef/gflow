import { describe, it, expect } from 'vitest'
import { toB64, fromB64 } from '../src/messaging/bytes'

describe('base64', () => {
  it('aller-retour sur des octets quelconques', () => {
    const src = new Uint8Array(70000).map((_, i) => (i * 31) % 256)
    expect(fromB64(toB64(src))).toEqual(src)
  })
  it('vide', () => {
    expect(fromB64(toB64(new Uint8Array()))).toEqual(new Uint8Array())
  })
})
