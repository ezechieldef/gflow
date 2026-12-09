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
  placeholder?: 'person' | 'scene' | 'folder'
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
</script>

<template>
  <div class="media-card" :class="mode">
    <div class="media-frame" :class="{ pending }">
      <AssetThumb :asset-id="id" :type="type" :lazy="mode !== 'viewer'" :controls="mode === 'viewer'" :label="label">
        <template #placeholder><UiIcon v-if="!pending" :name="placeholder ?? type" /></template>
      </AssetThumb>
      <span v-if="showMetadata && (id || status)" class="media-marker media-type" data-test="media-type" role="img" :aria-label="mediaLabel(type)" :title="mediaLabel(type)">
        <UiIcon :name="type" />
      </span>
      <span v-if="showMetadata && mode !== 'compact' && ratio" class="media-marker media-ratio" data-test="media-ratio">{{ ratio }}</span>
      <span v-if="showMetadata && mode !== 'compact' && duration" class="media-marker media-duration" data-test="media-duration">{{ duration }}</span>
    </div>
    <div v-if="label && mode !== 'viewer' && mode !== 'chip'" class="media-label" :title="label">{{ label }}</div>
    <div v-if="status && mode !== 'viewer'" class="media-status" :class="{ failed: status === 'échec' }">
      <UiBadge :tone="status === 'échec' ? 'danger' : status === 'terminée' ? 'success' : 'neutral'">{{ statusLabel }}</UiBadge>
    </div>
  </div>
</template>

<style scoped>
.media-card { min-width: 0; color: var(--color-ink); }
.media-frame { position: relative; overflow: hidden; isolation: isolate; border-radius: .8rem; background: var(--color-raised); }
.media-frame :deep(.thumb) { aspect-ratio: v-bind(aspect); border-radius: 0; }
.media-frame :deep(.thumb > svg) { width: 24px; height: 24px; }
.viewer .media-frame :deep(.thumb) { max-height: 72dvh; margin-inline: auto; background: #101014; }
.viewer .media-frame :deep(img), .viewer .media-frame :deep(video) { object-fit: contain; }
.viewer .media-ratio, .viewer .media-duration { display: none; }
.compact .media-frame :deep(.play-mark) { width: 24px; height: 24px; }
.compact .media-frame :deep(.play-mark svg) { width: 12px; height: 12px; }
.chip .media-frame { border-radius: .4rem; }
.chip .media-frame :deep(.thumb > svg) { width: 14px; height: 14px; }
.chip .media-frame :deep(.play-mark) { display: none; }
.media-marker { position: absolute; display: inline-flex; align-items: center; min-height: 22px; padding: .16rem .4rem; border-radius: 6px; background: #101015e8; color: white; font-size: .75rem; line-height: 1; font-variant-numeric: tabular-nums; pointer-events: none; }
.media-marker svg { width: 14px; height: 14px; }
.media-type { top: .45rem; left: .45rem; }
.media-ratio { top: .45rem; right: .45rem; }
.media-duration { right: .45rem; bottom: .45rem; }
.media-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .8125rem; font-weight: 550; padding: .55rem .3rem .2rem; }
.media-status { padding: .3rem; }
.media-status.failed { background: #40242a; border-radius: .5rem; }
.pending::after { content: ''; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(105deg, transparent 25%, #ffffff15 50%, transparent 75%); transform: translateX(-100%); animation: shimmer 1.75s ease-in-out infinite; }
@keyframes shimmer { to { transform: translateX(100%); } }
@media (prefers-reduced-motion: reduce) { .pending::after { animation: none; } }
</style>
