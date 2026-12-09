<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
import { useAssetUrl } from '../composables'
import UiIcon from './ui/UiIcon.vue'

// Lecteur vidéo plein écran : fond noir, lecture automatique, plein écran natif du navigateur demandé à l'ouverture.
const props = defineProps<{ assetId: string; label?: string }>()
const emit = defineEmits<{ close: [] }>()
const url = useAssetUrl(() => props.assetId)
const root = useTemplateRef<HTMLDialogElement>('root')

onMounted(() => {
  const el = root.value!
  if (el.isConnected && el.showModal) el.showModal()
  else el.setAttribute('open', '')
  void el.requestFullscreen?.().catch(() => { /* refusé : l'overlay plein cadre suffit */ })
})
onBeforeUnmount(() => {
  if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => {})
  root.value?.close?.()
})
function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen?.()
  else void root.value?.requestFullscreen?.().catch(() => {})
}
</script>

<template>
  <dialog ref="root" class="lightbox" aria-modal="true" :aria-label="label ?? 'Lecture de la vidéo'" data-test="video-lightbox" @cancel.prevent="emit('close')" @click.self="emit('close')">
    <video v-if="url" :src="url" controls autoplay playsinline data-test="lightbox-video" />
    <p v-else class="muted">Chargement…</p>
    <div class="lightbox-bar">
      <button type="button" class="round" data-test="lightbox-fullscreen" aria-label="Plein écran" title="Plein écran" @click="toggleFullscreen"><UiIcon name="expand" /></button>
      <button type="button" class="round" data-test="lightbox-close" aria-label="Fermer" title="Fermer" @click="emit('close')"><UiIcon name="close" /></button>
    </div>
  </dialog>
</template>

<style scoped>
.lightbox { position: fixed; inset: 0; width: 100%; height: 100%; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; background: #000; color: var(--color-ink); display: grid; place-items: center; }
.lightbox::backdrop { background: #000; }
.lightbox video { width: 100%; height: 100%; object-fit: contain; background: #000; }
.lightbox-bar { position: absolute; top: .75rem; right: .75rem; display: flex; gap: .5rem; z-index: 1; }
.round { display: grid; place-items: center; width: 40px; min-height: 40px; padding: 0; border-radius: 50%; background: var(--color-glass); -webkit-backdrop-filter: var(--glass-filter); backdrop-filter: var(--glass-filter); color: #fff; }
.round:hover:not(:disabled) { background: rgb(70 70 70 / .85); }
</style>
