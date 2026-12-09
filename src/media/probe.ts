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
      return await probeVideo(blob)
    }
  } catch {
    /* décodage impossible : dimensions inconnues */
  }
  return {}
}

function probeVideo(blob: Blob): Promise<MediaInfo> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    const url = URL.createObjectURL(blob)
    const timer = setTimeout(() => finish(new Error('Lecture des métadonnées trop longue')), 8000)
    function finish(error?: Error) {
      clearTimeout(timer)
      video.onloadedmetadata = null
      video.onerror = null
      URL.revokeObjectURL(url)
      video.removeAttribute('src')
      video.load()
      if (error) reject(error)
    }
    video.preload = 'metadata'
    video.muted = true
    video.onloadedmetadata = () => {
      const info = { width: video.videoWidth, height: video.videoHeight, durationSec: video.duration }
      finish()
      resolve(info)
    }
    video.onerror = () => finish(new Error('Vidéo illisible'))
    video.src = url
  })
}

const NUM: Record<Ratio, number> = { '1:1': 1, '9:16': 9 / 16, '3:4': 3 / 4, '4:3': 4 / 3, '16:9': 16 / 9 }

export function ratioBadge(requested: Ratio, actual: { width: number; height: number }): 'ok' | 'format-different' {
  const r = actual.width / actual.height
  return Math.abs(r - NUM[requested]) / NUM[requested] <= 0.05 ? 'ok' : 'format-different'
}
