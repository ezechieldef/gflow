import type { Asset, MediaKind, Ratio } from '../storage/types'

export function formatDuration(seconds?: number | null): string | null {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return null
  const whole = Math.floor(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

export function mediaLabel(kind: MediaKind): string {
  return kind === 'video' ? 'Vidéo' : 'Image'
}

export function formatRatio(asset?: Pick<Asset, 'width' | 'height'> | null, fallback?: Ratio): string | undefined {
  if (!asset?.width || !asset.height || !Number.isSafeInteger(asset.width) || !Number.isSafeInteger(asset.height) || asset.width < 0 || asset.height < 0) return fallback
  const { width, height } = asset
  const common = [[16, 9], [9, 16], [1, 1], [4, 3], [3, 4], [3, 2], [2, 3]]
  const close = common.find(([w, h]) => Math.abs((width * h) / (height * w) - 1) <= 0.01)
  if (close) return close.join(':')

  let a = width
  let b = height
  while (b) [a, b] = [b, a % b]
  return `${width / a}:${height / a}`
}
