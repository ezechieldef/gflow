import {
  ALL_FORMATS, AudioBufferSink, AudioSample, AudioSampleSource, BlobSource, BufferTarget,
  CanvasSink, CanvasSource, Input, Mp4OutputFormat, Output, canEncodeAudio, canEncodeVideo,
  type InputAudioTrack,
} from 'mediabunny'
import type { Repos } from '../../storage/repos'
import type { Montage, MontageClip } from '../../storage/types'
import { outputSize, sourceTime, timeline } from './timeline'

const SAMPLE_RATE = 48_000
const AUDIO_CHUNK = 4096
const AUDIO_BITRATE = 192_000

async function openMedia(repo: Repos, id: string, signal: AbortSignal) {
  const asset = repo.getAsset(id)
  const bytes = asset ? await repo.readAsset(id) : null
  signal.throwIfAborted()
  if (!asset || !bytes) throw new Error('Une vidéo source est introuvable.')
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(new Blob([bytes as BlobPart], { type: asset.mime })),
  })
  return input
}

async function inspect(repo: Repos, clips: MontageClip[], signal: AbortSignal) {
  const sources = []
  let fps = 30
  const ids = [...new Set(clips.map(clip => clip.assetId))]
  for (const [index, id] of ids.entries()) {
    const asset = repo.getAsset(id)
    if (!asset) throw new Error('Une vidéo source est introuvable.')
    if (index > 0 && asset.width && asset.height) {
      sources.push({ width: asset.width, height: asset.height })
      continue
    }
    const input = await openMedia(repo, id, signal)
    try {
      const video = await input.getPrimaryVideoTrack()
      if (!video) throw new Error('Un fichier source ne contient pas de piste vidéo.')
      sources.push({ width: await video.getDisplayWidth(), height: await video.getDisplayHeight() })
      if (index === 0) {
        const rate = (await video.computePacketStats(120)).averagePacketRate
        if (Number.isFinite(rate) && rate > 0) {
          const standard = [23.976, 24, 25, 29.97, 30, 50, 59.94, 60].find(candidate => Math.abs(rate - candidate) < .012)
          fps = standard ?? Math.round(rate * 1000) / 1000
        }
      }
    } finally { input.dispose() }
    signal.throwIfAborted()
  }
  return { fps, sources }
}

function* frameTimes(first: number, last: number, fps: number, clip: MontageClip, start: number, origin: number) {
  for (let frame = first; frame < last; frame++) yield origin + sourceTime(clip, frame / fps - start)
}

function stereo(buffer: AudioBuffer) {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, channel) => buffer.getChannelData(channel))
  const at = (channel: number, index: number, fraction: number) => {
    const data = channels[channel]
    if (!data) return 0
    return data[index] + ((data[index + 1] ?? data[index]) - data[index]) * fraction
  }
  return (offset: number): [number, number] => {
    const index = Math.min(buffer.length - 1, Math.max(0, Math.floor(offset)))
    const fraction = Math.max(0, offset - Math.floor(offset))
    const left = at(0, index, fraction)
    if (channels.length === 1) return [left, left]
    const right = at(1, index, fraction)
    if (channels.length === 4) return [left + .5 * at(2, index, fraction), right + .5 * at(3, index, fraction)]
    if (channels.length >= 5) {
      const center = Math.SQRT1_2 * at(2, index, fraction)
      const surround = channels.length >= 6 ? 4 : 3
      return [left + center + Math.SQRT1_2 * at(surround, index, fraction), right + center + Math.SQRT1_2 * at(surround + 1, index, fraction)]
    }
    return [left, right]
  }
}

async function writeAudio(track: InputAudioTrack | null, audio: AudioSampleSource, clip: MontageClip,
  start: number, end: number, origin: number, signal: AbortSignal) {
  const first = Math.round(start * SAMPLE_RATE)
  const last = Math.round(end * SAMPLE_RATE)
  const sourceStart = origin + clip.trimStart
  const sourceEnd = origin + clip.trimEnd
  const sink = track ? new AudioBufferSink(track) : null
  const initial = sink ? await sink.getBuffer(sourceStart) : null
  const iterator = sink?.buffers(initial?.timestamp ?? sourceStart, sourceEnd)
  let sample = iterator ? (await iterator.next()).value : undefined
  let readStereo = sample && stereo(sample.buffer)
  try {
    for (let frame = first; frame < last; frame += AUDIO_CHUNK) {
      signal.throwIfAborted()
      const count = Math.min(AUDIO_CHUNK, last - frame)
      const pcm = new Float32Array(count * 2)
      for (let index = 0; index < count && sample; index++) {
        const time = origin + sourceTime(clip, (frame + index) / SAMPLE_RATE - start)
        // Chaque tampon est décodé une seule fois. Les intervalles sans piste restent silencieux.
        while (sample && time >= sample.timestamp + sample.duration) {
          sample = (await iterator!.next()).value
          readStereo = sample && stereo(sample.buffer)
        }
        if (sample && readStereo && time >= sample.timestamp) {
          const [left, right] = readStereo((time - sample.timestamp) * sample.buffer.sampleRate)
          pcm[index * 2] = Math.max(-1, Math.min(1, left))
          pcm[index * 2 + 1] = Math.max(-1, Math.min(1, right))
        }
      }
      const chunk = new AudioSample({ data: pcm, format: 'f32', numberOfChannels: 2, sampleRate: SAMPLE_RATE, timestamp: frame / SAMPLE_RATE })
      try { await audio.add(chunk) } finally { chunk.close() }
    }
  } finally { await iterator?.return() }
}

export async function exportMontage(repo: Repos, montage: Montage, clips: MontageClip[], signal: AbortSignal, progress: (fraction: number) => void) {
  const { segments, total } = timeline(clips)
  if (!segments.length) throw new Error('Ajoutez au moins une vidéo au montage.')
  const { fps, sources } = await inspect(repo, clips, signal)
  const size = outputSize(montage.ratio, sources)
  const { width, height } = size
  const bitrate = Math.max(1_000_000, Math.min(16_000_000, Math.round(width * height * fps * .12)))
  const [videoSupported, audioSupported] = await Promise.all([
    canEncodeVideo('avc', { width, height, bitrate, frameRate: fps }),
    canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: SAMPLE_RATE, bitrate: AUDIO_BITRATE }),
  ])
  signal.throwIfAborted()
  if (!videoSupported || !audioSupported) throw new Error('Ce navigateur ne prend pas en charge l’encodage MP4 H.264 et AAC sur cet appareil.')
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Le moteur de rendu vidéo n’est pas disponible.')
  const target = new BufferTarget()
  const output = new Output({ format: new Mp4OutputFormat(), target })
  const videoSource = new CanvasSource(canvas, { codec: 'avc', bitrate })
  const audioSource = new AudioSampleSource({ codec: 'aac', bitrate: AUDIO_BITRATE })
  output.addVideoTrack(videoSource, { frameRate: fps })
  output.addAudioTrack(audioSource)

  const abort = () => { void output.cancel().catch(() => {}) }
  signal.addEventListener('abort', abort, { once: true })
  try {
    await output.start()
    for (const { clip, start, end } of segments) {
      const input = await openMedia(repo, clip.assetId, signal)
      try {
        const [video, audio] = await Promise.all([input.getPrimaryVideoTrack(), input.getPrimaryAudioTrack()])
        if (!video || !await video.canDecode()) throw new Error('Le navigateur ne peut pas décoder cette vidéo source.')
        if (audio && !await audio.canDecode()) throw new Error('Le navigateur ne peut pas décoder le son d’une vidéo source.')
        const origin = await input.getFirstTimestamp(audio ? [video, audio] : [video])
        const sink = new CanvasSink(video, { width, height, fit: 'contain', poolSize: 2 })
        const first = Math.ceil(start * fps - 1e-8)
        const last = Math.ceil(end * fps - 1e-8)
        const writeFrames = async () => {
          let index = first
          for await (const frame of sink.canvasesAtTimestamps(frameTimes(first, last, fps, clip, start, origin))) {
            signal.throwIfAborted()
            const timestamp = index / fps
            context.fillStyle = 'black'
            context.fillRect(0, 0, width, height)
            if (frame) context.drawImage(frame.canvas, 0, 0)
            await videoSource.add(timestamp, Math.min(1 / fps, total - timestamp))
            progress(Math.min(.97, (++index / fps) / total * .97))
          }
        }
        await Promise.all([writeFrames(), writeAudio(audio, audioSource, clip, start, end, origin, signal)])
      } finally { input.dispose() }
    }
    signal.throwIfAborted()
    videoSource.close()
    audioSource.close()
    await output.finalize()
    signal.throwIfAborted()
    if (!target.buffer) throw new Error('L’export MP4 est vide.')
    const asset = await repo.addMontageExport(montage.projectId, montage.name, { ...size, duration: total }, new Uint8Array(target.buffer), signal)
    progress(1)
    return asset
  } catch (error) {
    await output.cancel().catch(() => {})
    signal.throwIfAborted()
    throw error
  } finally { signal.removeEventListener('abort', abort) }
}
