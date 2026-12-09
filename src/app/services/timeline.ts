import type { MontageClip, VideoRatio } from '../../storage/types'

export type TimelineClip = Pick<MontageClip, 'trimStart' | 'trimEnd' | 'speed'>

export function clipDuration(clip: TimelineClip): number {
  return (clip.trimEnd - clip.trimStart) / clip.speed
}

export function sourceTime(clip: TimelineClip, localTime: number): number {
  return Math.min(clip.trimEnd, Math.max(clip.trimStart, clip.trimStart + localTime * clip.speed))
}

export function timeline<T extends TimelineClip>(clips: T[]) {
  let total = 0
  const segments = clips.map(clip => {
    const start = total
    const duration = clipDuration(clip)
    total += duration
    return { clip, start, end: total, duration }
  })
  return { segments, total }
}

export function locateTime<T extends TimelineClip>(segments: ReturnType<typeof timeline<T>>['segments'], time: number) {
  const index = segments.findIndex(segment => time < segment.end)
  const segment = index < 0 ? segments.at(-1) : segments[index]
  if (!segment) return null
  return { segment, source: sourceTime(segment.clip, time - segment.start) }
}

export function outputSize(ratio: VideoRatio, sources: { width: number; height: number }[]) {
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2)
  const largest = Math.max(0, ...sources.map(source => Math.min(source.width, source.height)))
  const short = even(Math.min(largest || 720, 1080))
  const long = even(short * 16 / 9)
  return ratio === '9:16' ? { width: short, height: long } : { width: long, height: short }
}

export function formatTimelineTime(seconds: number): string {
  const centiseconds = Math.round(Math.max(0, seconds) * 100)
  const whole = Math.floor(centiseconds / 100)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')},${String(centiseconds % 100).padStart(2, '0')}`
}
