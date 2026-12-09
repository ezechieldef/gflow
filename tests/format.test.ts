import { describe, expect, it } from 'vitest'
import { formatDuration, formatRatio, mediaLabel } from '../src/app/format'

describe('format des médias', () => {
  it('affiche la durée en minutes et secondes', () => {
    expect(formatDuration(8.4)).toBe('0:08')
    expect(formatDuration(0)).toBe('0:00')
    expect(formatDuration(72)).toBe('1:12')
    expect(formatDuration(null)).toBeNull()
    expect(formatDuration(Infinity)).toBeNull()
  })

  it('utilise les dimensions réelles avec le ratio demandé comme solution de repli', () => {
    expect(formatRatio({ width: 1080, height: 1920 }, '16:9')).toBe('9:16')
    expect(formatRatio({ width: 2560, height: 1080 })).toBe('64:27')
    expect(formatRatio({ width: null, height: null }, '16:9')).toBe('16:9')
  })

  it('distingue les images et les vidéos', () => {
    expect(mediaLabel('image')).toBe('Image')
    expect(mediaLabel('video')).toBe('Vidéo')
  })
})
