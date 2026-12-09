<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
import { useAssetUrl } from '../composables'
import UiIcon from './ui/UiIcon.vue'

// Lecteur vidéo en fenêtre modale : lecture automatique, contrôles natifs (dont le plein écran, au choix de l'utilisateur).
const props = defineProps<{ assetId: string; label?: string }>()
const emit = defineEmits<{ close: [] }>()
const url = useAssetUrl(() => props.assetId)
const root = useTemplateRef<HTMLDialogElement>('root')

onMounted(() => {
  const el = root.value!
  if (el.isConnected && el.showModal) el.showModal()
  else el.setAttribute('open', '')
})
onBeforeUnmount(() => root.value?.close?.())
</script>

<template>
  <dialog ref="root" class="lightbox" aria-modal="true" :aria-label="label ?? 'Lecture de la vidéo'" data-test="video-lightbox" @cancel.prevent="emit('close')" @click.self="emit('close')">
    <div class="lightbox-body">
      <video v-if="url" :src="url" controls autoplay playsinline data-test="lightbox-video" />
      <p v-else class="muted">Chargement…</p>
      <p v-if="label" class="lightbox-label">{{ label }}</p>
      <button type="button" class="round" data-test="lightbox-close" aria-label="Fermer" title="Fermer" @click="emit('close')"><UiIcon name="close" /></button>
    </div>
  </dialog>
</template>

<style scoped>
.lightbox { position: fixed; inset: 0; margin: auto; padding: 0; width: fit-content; height: fit-content; max-width: 94vw; max-height: 94dvh; overflow: visible; border: 0; background: transparent; color: var(--color-ink); }
.lightbox::backdrop { background: #000c; -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); }
.lightbox-body { position: relative; display: grid; gap: .5rem; justify-items: center; }
.lightbox video { max-width: 94vw; max-height: 86dvh; border-radius: var(--radius-panel); background: #000; box-shadow: 0 24px 72px #000a; }
.lightbox-label { margin: 0; color: var(--color-subtle); font-size: .8125rem; }
.round { position: absolute; top: .6rem; right: .6rem; display: grid; place-items: center; width: 36px; min-height: 36px; padding: 0; border-radius: 50%; background: var(--color-glass); -webkit-backdrop-filter: var(--glass-filter); backdrop-filter: var(--glass-filter); color: #fff; }
.round:hover:not(:disabled) { background: rgb(70 70 70 / .85); }
</style>
