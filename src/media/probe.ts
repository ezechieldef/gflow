import type { Ratio } from '../storage/types'

export interface MediaInfo { width?: number; height?: number; durationSec?: number }

export async function probeMedia(bytes: Uint8Array, mime: string): Promise<MediaInfo> {
  try {
    const blob = new Blob([bytes as BlobPart], { type: mime })
    if (mime.startsWith('image/')) {
      if (typeof createImageBitmap !== 'function') return {}
      const bmp = await createImageBitmap(blob)
      const info = { width: bmp.width, height: bmp.height }
      bmp.close()
      return info
    }
    if (mime.startsWith('video/')) {
      const v = await loadVideo(blob)
      const info = { width: v.videoWidth, height: v.videoHeight, durationSec: v.duration }
      URL.revokeObjectURL(v.src)
      return info
    }
  } catch {
    /* décodage impossible : dimensions inconnues */
  }
  return {}
}

function loadVideo(blob: Blob): Promise<HTMLVideoElement> {
  return new Promise((res, rej) => {
    const v = document.createElement('video')
    v.preload = 'metadata'
    v.muted = true
    v.onloadedmetadata = () => res(v)
    v.onerror = () => rej(new Error('vidéo illisible'))
    v.src = URL.createObjectURL(blob)
  })
}

/** Image (PNG) extraite de la première image d'une vidéo, pour la joindre quand Gemini refuse une vidéo. */
export async function extractFrame(bytes: Uint8Array, mime: string): Promise<Uint8Array> {
  const blob = new Blob([bytes as BlobPart], { type: mime })
  const v = await loadVideo(blob)
  v.currentTime = 0
  await new Promise<void>(r => { v.onseeked = () => r(); v.currentTime = Math.min(0.05, v.duration / 2) })
  const c = document.createElement('canvas')
  c.width = v.videoWidth
  c.height = v.videoHeight
  c.getContext('2d')!.drawImage(v, 0, 0)
  URL.revokeObjectURL(v.src)
  const out = await new Promise<Blob | null>(r => c.toBlob(r, 'image/png'))
  if (!out) throw new Error('extraction de frame impossible')
  return new Uint8Array(await out.arrayBuffer())
}

const NUM: Record<Ratio, number> = { '16:9': 16 / 9, '9:16': 9 / 16 }

export function ratioBadge(requested: Ratio, actual: { width: number; height: number }): 'ok' | 'format-different' {
  const r = actual.width / actual.height
  return Math.abs(r - NUM[requested]) / NUM[requested] <= 0.05 ? 'ok' : 'format-different'
}
