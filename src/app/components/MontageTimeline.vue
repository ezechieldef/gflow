<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Asset, MontageClip } from '../../storage/types'
import { formatTimelineTime, timeline } from '../services/timeline'
import MediaCard from './MediaCard.vue'

const props = defineProps<{ clips: MontageClip[]; selected: string | null; position: number; assets: Map<string, Asset> }>()
const emit = defineEmits<{
  select: [string]; seek: [number]; move: [string, string]; trim: [string, number, number]
}>()
const track = computed(() => timeline(props.clips))
const dragging = ref<string | null>(null)
const over = ref<string | null>(null)
const trimming = ref<{ clip: MontageClip; side: 'start' | 'end'; x: number; width: number; start: number; end: number } | null>(null)
function drag(event: DragEvent, id: string) {
  dragging.value = id
  event.dataTransfer?.setData('text/plain', id)
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
}
function endDrag() { dragging.value = null; over.value = null }
function drop(id: string) {
  if (dragging.value) emit('move', dragging.value, id)
  endDrag()
}
function startTrim(event: PointerEvent, clip: MontageClip, side: 'start' | 'end') {
  if (event.button !== 0 || trimming.value) return
  const handle = event.currentTarget as HTMLButtonElement
  const width = handle.parentElement?.getBoundingClientRect().width ?? 0
  if (!width) return
  emit('select', clip.id)
  trimming.value = { clip, side, x: event.clientX, width, start: clip.trimStart, end: clip.trimEnd }
  handle.setPointerCapture(event.pointerId)
}
function updateTrim(event: PointerEvent) {
  const drag = trimming.value
  if (!drag) return
  const sourceDuration = props.assets.get(drag.clip.assetId)?.duration
  if (!sourceDuration) return
  const range = drag.clip.trimEnd - drag.clip.trimStart
  const delta = (event.clientX - drag.x) / drag.width * range
  const minimum = Math.min(.05, range)
  if (drag.side === 'start') drag.start = Math.min(drag.end - minimum, Math.max(0, drag.clip.trimStart + delta))
  else drag.end = Math.max(drag.start + minimum, Math.min(sourceDuration, drag.clip.trimEnd + delta))
}
function finishTrim(event: PointerEvent) {
  updateTrim(event)
  if (trimming.value) emit('trim', trimming.value.clip.id, trimming.value.start, trimming.value.end)
  trimming.value = null
}
function keyTrim(event: KeyboardEvent, clip: MontageClip, side: 'start' | 'end') {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
  const duration = props.assets.get(clip.assetId)?.duration
  if (!duration) return
  event.preventDefault()
  const delta = (event.key === 'ArrowRight' ? 1 : -1) * (event.shiftKey ? 1 : .1)
  const minimum = Math.min(.05, clip.trimEnd - clip.trimStart)
  if (side === 'start') emit('trim', clip.id, Math.min(clip.trimEnd - minimum, Math.max(0, clip.trimStart + delta)), clip.trimEnd)
  else emit('trim', clip.id, clip.trimStart, Math.max(clip.trimStart + minimum, Math.min(duration, clip.trimEnd + delta)))
}
</script>

<template>
  <div v-if="clips.length" class="timeline-scroller">
    <div class="timeline-track" :style="{ '--timeline-pixels': Math.max(clips.length * 90, track.total * 26) + 'px' }">
      <div class="timeline-row">
        <div v-for="{ clip, duration } in track.segments" :key="clip.id" class="timeline-clip"
          :class="{ selected: clip.id === selected, over: clip.id === over && clip.id !== dragging }" :style="{ flexGrow: duration }"
          @dragover.prevent="over = clip.id" @drop.prevent="drop(clip.id)">
          <button class="clip-body" type="button" draggable="true" :aria-pressed="clip.id === selected" :aria-label="`Sélectionner le clip ${clip.position}`"
            @dragstart="drag($event, clip.id)" @dragend="endDrag" @click="emit('select', clip.id)" @dblclick="emit('seek', track.segments[clip.position - 1].start)">
            <MediaCard :asset="assets.get(clip.assetId)" :asset-id="clip.assetId" type="video" mode="chip" />
            <span class="speed">×{{ clip.speed }}</span>
          </button>
          <button v-for="side in (['start', 'end'] as const)" :key="side" type="button" class="trim-handle" :class="side"
            :aria-label="side === 'start' ? `Rogner le début du clip ${clip.position}` : `Rogner la fin du clip ${clip.position}`"
            @pointerdown.stop="startTrim($event, clip, side)" @pointermove="updateTrim" @pointerup="finishTrim" @pointercancel="trimming = null"
            @keydown="keyTrim($event, clip, side)" />
        </div>
      </div>
      <div class="seek-row">
        <span class="playhead" aria-hidden="true" :style="{ left: (position / track.total * 100) + '%' }" />
        <input type="range" min="0" :max="track.total" step="any" :value="position" aria-label="Position sur la timeline"
          @input="emit('seek', ($event.target as HTMLInputElement).valueAsNumber)" />
      </div>
    </div>
    <p v-if="trimming" class="muted trim-readout">Début {{ trimming.start.toFixed(2) }} s · Fin {{ trimming.end.toFixed(2) }} s</p>
    <div class="ruler muted"><span>0:00</span><span>{{ formatTimelineTime(track.total) }}</span></div>
  </div>
  <p v-else class="muted">La timeline est vide.</p>
</template>

<style scoped>
.timeline-scroller { overflow-x: auto; padding: .25rem; }
.timeline-track { min-width: max(100%, var(--timeline-pixels)); position: relative; }
.timeline-row { display: flex; gap: 3px; min-width: 100%; }
.timeline-clip { position: relative; min-width: 0; flex-basis: 0; height: 65px; border: 1px solid var(--color-outline); border-radius: 8px; background: var(--color-raised); }
.timeline-clip.selected, .timeline-clip.over { border-color: var(--color-violet); }
.timeline-clip.over { box-shadow: inset 2px 0 var(--color-violet); }
.clip-body { position: relative; display: block; width: 100%; height: 100%; padding: 0; overflow: hidden; border: 0; cursor: grab; text-align: left; }
.clip-body :deep(.media-frame), .clip-body :deep(.thumb) { width: 100%; height: 63px; }
.speed { position: absolute; bottom: .2rem; left: .65rem; color: white; background: #101014e8; font: 600 .75rem var(--font-sans); padding: .1rem .22rem; border-radius: 4px; pointer-events: none; }
.trim-handle { position: absolute; top: 0; bottom: 0; width: 9px; padding: 0; border: 0; border-radius: 3px; background: #111114c9; cursor: ew-resize; touch-action: none; }
.trim-handle::after { content: ''; position: absolute; width: 2px; height: 15px; border-radius: 3px; background: var(--color-violet); inset: 0; margin: auto; }
.trim-handle.start { left: 0; }
.trim-handle.end { right: 0; }
.seek-row { position: static; }
.seek-row input { display: block; margin: 0; padding: .2rem 0; min-height: 22px; accent-color: var(--color-violet); background: transparent; }
.playhead { position: absolute; top: 0; bottom: 13px; width: 2px; background: var(--color-violet); pointer-events: none; z-index: 1; }
.ruler { display: flex; justify-content: space-between; font-size: .75rem; }
.trim-readout { margin-top: .3rem; }
</style>
