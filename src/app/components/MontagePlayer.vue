<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import type { MontageClip, VideoRatio } from '../../storage/types'
import { useAssetUrl } from '../composables'
import { formatTimelineTime, locateTime, timeline } from '../services/timeline'
import { useWorkspace } from '../stores/workspace'
import UiButton from './ui/UiButton.vue'
import UiIcon from './ui/UiIcon.vue'

const props = defineProps<{ clips: MontageClip[]; ratio: VideoRatio }>()
const emit = defineEmits<{ time: [number] }>()
const repo = useWorkspace().repos!
const video = useTemplateRef<HTMLVideoElement>('video')
const current = ref<string>()
const playing = ref(false)
const position = ref(0)
const error = ref('')
const { requestAnimationFrame, cancelAnimationFrame } = window
const track = computed(() => timeline(props.clips))
const active = computed(() => track.value.segments.find(item => item.clip.id === current.value))
const missing = computed(() => active.value && !repo.getAsset(active.value.clip.assetId))
const url = useAssetUrl(() => active.value?.clip.assetId)
let target = 0
let frame: number | undefined

function report(time: number) {
  position.value = time
  emit('time', time)
}
function stop() {
  playing.value = false
  video.value?.pause()
  if (frame !== undefined) cancelAnimationFrame(frame)
  frame = undefined
}
function startVideo() {
  const element = video.value
  if (!element || !playing.value || element.readyState < 1) return
  void element.play().catch(() => {
    if (element !== video.value) return
    stop()
    error.value = 'La lecture de cette vidéo a échoué.'
  })
}
function configure() {
  const element = video.value
  const segment = active.value
  if (!element || element.readyState < 1 || !segment) return
  element.playbackRate = segment.clip.speed
  element.preservesPitch = false
  element.currentTime = Math.min(target, element.duration)
  startVideo()
}
function seek(time: number) {
  const value = Math.min(track.value.total, Math.max(0, time))
  const located = locateTime(track.value.segments, value)
  error.value = ''
  const previous = current.value
  current.value = located?.segment.clip.id
  target = located?.source ?? 0
  report(value)
  if (previous === current.value) configure()
}
function advance() {
  const segment = active.value
  if (!playing.value || !segment) return
  if (segment.end >= track.value.total) {
    report(track.value.total)
    stop()
    return
  }
  seek(segment.end)
}
function tick() {
  frame = undefined
  if (!playing.value) return
  const element = video.value
  const segment = active.value
  if (element && segment && !element.seeking && !element.paused && element.readyState >= 2) {
    if (element.currentTime >= segment.clip.trimEnd) {
      element.pause()
      advance()
    } else {
      const elapsed = (element.currentTime - segment.clip.trimStart) / segment.clip.speed
      report(Math.min(segment.end, segment.start + Math.max(0, elapsed)))
    }
  }
  if (playing.value) frame = requestAnimationFrame(tick)
}
async function toggle() {
  if (playing.value) { stop(); return }
  if (!props.clips.length) return
  playing.value = true
  if (position.value >= track.value.total) seek(0)
  await nextTick()
  startVideo()
  if (frame === undefined && playing.value) frame = requestAnimationFrame(tick)
}
watch(() => props.clips, () => { stop(); seek(position.value) }, { immediate: true })
onBeforeUnmount(stop)
defineExpose({ seek, stop })
</script>

<template>
  <section class="montage-player" aria-label="Aperçu du montage">
    <div class="player-frame" :class="{ portrait: ratio === '9:16' }">
      <video v-if="url && active" :key="active.clip.id" ref="video" :src="url" playsinline preload="auto"
        @loadedmetadata="configure" @ended="advance" @error="stop(); error = 'La vidéo source est illisible.'" />
      <span v-else-if="!active" class="muted">Ajoutez des vidéos pour prévisualiser le montage.</span>
      <span v-else-if="missing" class="detail-error">La vidéo source est introuvable.</span>
      <span v-else class="muted">Chargement…</span>
    </div>
    <div class="row flex-wrap">
      <UiButton variant="icon" :aria-label="playing ? 'Mettre en pause' : 'Lire le montage'" :disabled="!clips.length || !!missing" @click="toggle">
        <UiIcon :name="playing ? 'pause' : 'play'" />
      </UiButton>
      <span class="time">{{ formatTimelineTime(position) }} / {{ formatTimelineTime(track.total) }}</span>
      <p v-if="error" class="detail-error" role="alert">{{ error }}</p>
    </div>
  </section>
</template>

<style scoped>
.montage-player { display: grid; gap: .55rem; justify-items: center; }
.player-frame { position: relative; display: grid; place-items: center; justify-self: center; width: min(100%, 56rem, 95dvh); aspect-ratio: 16 / 9; background: #020203; color: var(--color-subtle); border-radius: var(--radius-control); overflow: hidden; text-align: center; padding: 1rem; }
.player-frame.portrait { width: min(100%, 33dvh); aspect-ratio: 9 / 16; }
.player-frame video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
.time { font-variant-numeric: tabular-nums; }
</style>
