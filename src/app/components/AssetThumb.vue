<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useAssetUrl, useNearViewport } from '../composables'
import { useWorkspace } from '../stores/workspace'
import UiIcon from './ui/UiIcon.vue'

const props = defineProps<{
  assetId: string | null | undefined
  type?: 'image' | 'video'
  lazy?: boolean
  controls?: boolean
  label?: string
}>()
const ws = useWorkspace()
const thumb = useTemplateRef('thumb')
const video = useTemplateRef<HTMLVideoElement>('video')
const near = useNearViewport(thumb, () => !!props.lazy)
const url = useAssetUrl(() => !props.lazy || near.value ? props.assetId : null)
const kind = computed(() => props.type ?? (props.assetId ? ws.repos?.getAsset(props.assetId)?.type : undefined) ?? 'image')
const playing = ref(false)
const hovered = ref(false)
const poster = ref<string>()

watch([url, kind, () => props.controls], ([src, type, controls], _, onCleanup) => {
  poster.value = undefined
  if (!src || type !== 'video' || controls) return
  const preview = document.createElement('video')
  preview.muted = true
  preview.preload = 'auto'
  function clean() {
    preview.removeAttribute('src')
    preview.load()
  }
  preview.onloadeddata = () => {
    try {
      if (!preview.videoWidth || !preview.videoHeight) return
      const canvas = document.createElement('canvas')
      const scale = Math.min(1, 640 / Math.max(preview.videoWidth, preview.videoHeight))
      canvas.width = Math.max(1, Math.round(preview.videoWidth * scale))
      canvas.height = Math.max(1, Math.round(preview.videoHeight * scale))
      const context = canvas.getContext('2d')
      if (context) {
        context.drawImage(preview, 0, 0, canvas.width, canvas.height)
        poster.value = canvas.toDataURL('image/jpeg', .8)
      }
    } catch { /* la vidéo reste lisible au survol */ } finally { clean() }
  }
  preview.onerror = clean
  preview.src = src
  onCleanup(() => {
    preview.onloadeddata = null
    preview.onerror = null
    clean()
  })
})

function playPreview() {
  if (props.controls || !video.value || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  void video.value.play().catch(() => {})
}
watch(video, () => {
  playing.value = false
  if (hovered.value) playPreview()
})
function enterPreview(event: PointerEvent) {
  if (event.pointerType !== 'mouse') return
  hovered.value = true
  playPreview()
}
function pausePreview() {
  hovered.value = false
  if (!props.controls) video.value?.pause()
}
</script>

<template>
  <div ref="thumb" class="thumb" @pointerenter="enterPreview" @pointerleave="pausePreview">
    <video v-if="url && kind === 'video'" ref="video" :src="url" :poster="poster" :muted="!controls" :loop="!controls" :controls="controls" :preload="controls ? 'auto' : 'none'" :aria-label="controls ? label : undefined" playsinline @playing="playing = true" @pause="playing = false" />
    <img v-else-if="url" :src="url" :alt="controls ? (label ?? '') : ''" decoding="async" />
    <slot v-else name="placeholder"><UiIcon :name="kind" /></slot>
    <span v-if="assetId && kind === 'video' && !controls && (!playing || !url)" class="play-mark"><UiIcon name="play" /></span>
  </div>
</template>

<style scoped>
.thumb { position: relative; width: 100%; aspect-ratio: 1; background: var(--color-raised); border-radius: var(--radius-control); overflow: hidden; display: grid; place-items: center; color: var(--color-subtle); }
.thumb img, .thumb video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.play-mark { position: absolute; z-index: 1; left: 50%; top: 50%; transform: translate(-50%, -50%); display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; background: #101015dc; color: white; pointer-events: none; }
.play-mark svg { width: 16px; height: 16px; fill: currentColor; }
</style>
