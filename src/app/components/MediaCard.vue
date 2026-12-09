<script setup lang="ts">
import { computed } from 'vue'
import type { Asset, GenStatus, MediaKind, Ratio } from '../../storage/types'
import { formatDuration, formatRatio, mediaLabel } from '../format'
import { useWorkspace } from '../stores/workspace'
import AssetThumb from './AssetThumb.vue'
import UiBadge from './ui/UiBadge.vue'
import UiIcon from './ui/UiIcon.vue'

const props = defineProps<{
  asset?: Asset | null
  assetId?: string | null
  type?: MediaKind
  ratio?: Ratio
  status?: GenStatus
  label?: string
  mode?: 'compact' | 'viewer' | 'chip' | 'cover'
  placeholder?: 'person' | 'folder'
}>()
const ws = useWorkspace()
const asset = computed(() => props.asset ?? (props.assetId ? ws.repos?.getAsset(props.assetId) : null))
const id = computed(() => asset.value?.id ?? props.assetId)
const type = computed(() => asset.value?.type ?? props.type ?? 'image')
const ratio = computed(() => formatRatio(asset.value, props.ratio))
const aspect = computed(() => {
  if (props.mode === 'chip') return '1 / 1'
  if (props.mode === 'cover') return '16 / 9'
  if (asset.value?.width && asset.value.height) return `${asset.value.width} / ${asset.value.height}`
  return ratio.value?.replace(':', ' / ') ?? '4 / 3'
})
const duration = computed(() => type.value === 'video' ? formatDuration(asset.value?.duration) : null)
const pending = computed(() => !id.value && (props.status === 'en_attente' || props.status === 'en_cours'))
const statusLabel = computed(() => props.status?.replace('_', ' '))
const showMetadata = computed(() => props.mode !== 'chip' && props.mode !== 'cover')
// Galerie : seul le ▶ des vidéos reste affiché ; viewer/compact gardent le marqueur de type.
const showTypeMarker = computed(() => showMetadata.value && !!(id.value || props.status) && (props.mode ? true : type.value === 'video'))
</script>

<template>
  <div class="media-card" :class="[mode ?? 'gallery', { failed: status === 'échec' }]">
    <div class="media-frame" :class="{ pending }">
      <AssetThumb :asset-id="id" :type="type" :lazy="mode !== 'viewer'" :controls="mode === 'viewer'" :label="label">
        <template #placeholder><UiIcon v-if="!pending" :name="placeholder ?? type" /></template>
      </AssetThumb>
      <span v-if="showTypeMarker" class="media-marker media-type" data-test="media-type" role="img" :aria-label="mediaLabel(type)" :title="mediaLabel(type)">
        <UiIcon :name="type" />
      </span>
      <span v-if="showMetadata && mode && mode !== 'compact' && ratio" class="media-marker media-ratio" data-test="media-ratio">{{ ratio }}</span>
      <span v-if="showMetadata && mode !== 'compact' && duration" class="media-marker media-duration" data-test="media-duration">{{ duration }}</span>
      <span v-if="status === 'échec'" class="media-failed-mark" aria-hidden="true"><UiIcon name="close" /></span>
    </div>
    <div v-if="label && mode !== 'viewer' && mode !== 'chip'" class="media-label" :title="label">{{ label }}</div>
    <div v-if="status && mode !== 'viewer'" class="media-status" :class="{ failed: status === 'échec' }">
      <UiBadge :tone="status === 'échec' ? 'danger' : status === 'terminée' ? 'success' : 'neutral'">{{ statusLabel }}</UiBadge>
    </div>
  </div>
</template>

<style scoped>
.media-card { position: relative; min-width: 0; color: var(--color-ink); }
.media-card.gallery { height: 100%; }
.media-frame { position: relative; overflow: hidden; isolation: isolate; border-radius: var(--radius-panel); background: var(--color-surface); }
.media-frame :deep(.thumb) { aspect-ratio: v-bind(aspect); border-radius: 0; }
.gallery .media-frame { height: 100%; }
.gallery .media-frame :deep(.thumb) { height: 100%; width: 100%; }
.gallery .media-frame :deep(.play-mark) { display: none; }
.media-frame :deep(.thumb > svg) { width: 24px; height: 24px; }
.viewer .media-frame { background: #000; }
.viewer .media-frame :deep(.thumb) { max-height: 72dvh; margin-inline: auto; background: #000; }
.viewer .media-frame :deep(img), .viewer .media-frame :deep(video) { object-fit: contain; }
.viewer .media-ratio, .viewer .media-duration { display: none; }
.compact .media-frame { border-radius: 12px; }
.compact .media-frame :deep(.play-mark) { width: 24px; height: 24px; }
.compact .media-frame :deep(.play-mark svg) { width: 12px; height: 12px; }
.chip .media-frame { border-radius: .4rem; }
.chip .media-frame :deep(.thumb > svg) { width: 14px; height: 14px; }
.chip .media-frame :deep(.play-mark) { display: none; }
.media-marker { position: absolute; display: inline-flex; align-items: center; min-height: 24px; padding: .16rem .45rem; border-radius: 9999px; background: var(--color-glass); -webkit-backdrop-filter: var(--glass-filter); backdrop-filter: var(--glass-filter); color: white; font-size: .75rem; line-height: 1; font-variant-numeric: tabular-nums; pointer-events: none; transition: opacity 180ms ease; }
.media-marker svg { width: 14px; height: 14px; }
.media-type { top: .55rem; left: .55rem; }
.media-ratio { top: .55rem; right: .55rem; }
.media-duration { right: .55rem; bottom: .55rem; }
.gallery .media-duration { opacity: 0; }
.media-card:hover .media-duration, .media-card:focus-within .media-duration, :global(.gallery-tile:hover) .media-duration, :global(.gallery-tile:focus-within) .media-duration { opacity: 1; }
.media-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .8125rem; padding: .55rem .3rem .2rem; }
.gallery .media-label { position: absolute; inset: auto 0 0; padding: 1.8rem .8rem .65rem; background: linear-gradient(transparent, #000c); border-radius: 0 0 var(--radius-panel) var(--radius-panel); opacity: 0; pointer-events: none; transition: opacity 180ms ease; }
.media-card:hover .media-label, .media-card:focus-within .media-label, :global(.gallery-tile:hover) .media-label, :global(.gallery-tile:focus-within) .media-label { opacity: 1; }
.media-status { padding: .3rem; }
.gallery .media-status { position: absolute; left: .55rem; bottom: .55rem; padding: 0; pointer-events: none; }
.gallery .media-status.failed { display: none; }
.failed .media-frame::before { content: ''; position: absolute; inset: 0; z-index: 1; background: #3a1319b8; pointer-events: none; }
.media-failed-mark { position: absolute; inset: 0; z-index: 1; display: grid; place-items: center; color: var(--color-critical); pointer-events: none; }
.media-failed-mark svg { width: 28px; height: 28px; }
.pending::after { content: ''; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(105deg, transparent 25%, #ffffff18 50%, transparent 75%); transform: translateX(-100%); animation: shimmer 1.75s ease-in-out infinite; }
@keyframes shimmer { to { transform: translateX(100%); } }
@media (prefers-reduced-motion: reduce) { .pending::after { animation: none; } }
</style>
