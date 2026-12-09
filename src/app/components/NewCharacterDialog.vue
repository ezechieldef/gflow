<script setup lang="ts">
import { IMAGE_RATIOS } from '../format'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { imageFromClipboard } from '../clipboard'
import type { Ratio } from '../../storage/types'
import { createCharacterFromAsset, createCharacterFromPrompt } from '../services/characters'
import UiBadge from './ui/UiBadge.vue'
import UiButton from './ui/UiButton.vue'
import UiDialog from './ui/UiDialog.vue'
import UiInput from './ui/UiInput.vue'
import { useProject } from '../stores/project'
import { useTasks } from '../stores/tasks'
import { useWorkspace } from '../stores/workspace'

const props = defineProps<{ projectId: string }>()
const emit = defineEmits<{ created: [string]; close: [] }>()
const ws = useWorkspace()
const tasks = useTasks()
const proj = useProject(() => props.projectId)

const mode = ref<'prompt' | 'import' | 'asset'>('prompt')
const name = ref('')
const prompt = ref('')
const ratio = ref<Ratio>('9:16')
const assetId = ref('')
const file = ref<File | null>(null)
const error = ref<string | null>(null)
const busy = ref(false)
const previewUrl = ref<string | null>(null)
watch(file, f => {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = f && URL.createObjectURL ? URL.createObjectURL(f) : null
})
onBeforeUnmount(() => { if (previewUrl.value) URL.revokeObjectURL(previewUrl.value) })
// Coller une image (⌘V / Ctrl+V) bascule sur « Importer » avec cette image.
function onPaste(event: ClipboardEvent) {
  const image = imageFromClipboard(event)
  if (!image) return
  event.preventDefault()
  file.value = image
  mode.value = 'import'
  error.value = null
}
const images = computed(() => proj.assets.value.filter(a => a.type === 'image'))

async function create() {
  error.value = null
  busy.value = true
  try {
    let id: string
    if (mode.value === 'prompt') {
      id = (await createCharacterFromPrompt(ws.repos!, tasks.service(), props.projectId, name.value, prompt.value, ratio.value)).id
    } else {
      let chosen = assetId.value
      if (mode.value === 'import') {
        const imported = file.value ? await proj.importFileAsset(file.value) : null
        proj.refresh()
        if (!imported || imported.type !== 'image') throw new Error('Choisissez une image à importer.')
        chosen = imported.id
      }
      if (!chosen) throw new Error('Choisissez une image.')
      id = createCharacterFromAsset(ws.repos!, props.projectId, name.value, chosen).id
    }
    emit('created', id)
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UiDialog title="Nouveau personnage" @close="emit('close')" @paste="onPaste">
    <UiInput v-model="name" autofocus aria-label="Nom" data-test="char-name" placeholder="Nom" />
    <div class="row flex-wrap">
      <UiButton data-test="mode-prompt" :variant="mode === 'prompt' ? 'primary' : 'default'" :aria-pressed="mode === 'prompt'" @click="mode = 'prompt'">À partir d’un prompt</UiButton>
      <UiButton data-test="mode-import" :variant="mode === 'import' ? 'primary' : 'default'" :aria-pressed="mode === 'import'" @click="mode = 'import'">Importer</UiButton>
      <UiButton data-test="mode-asset" :variant="mode === 'asset' ? 'primary' : 'default'" :aria-pressed="mode === 'asset'" @click="mode = 'asset'">Image du projet</UiButton>
    </div>
    <template v-if="mode === 'prompt'">
      <textarea v-model="prompt" data-test="char-prompt" aria-label="Prompt du personnage" placeholder="Décrivez le personnage (le portrait puis le corps seront générés)" />
      <select v-model="ratio" aria-label="Ratio"><option v-for="r in IMAGE_RATIOS" :key="r" :value="r">{{ r }}</option></select>
    </template>
    <div v-else-if="mode === 'import'" class="import-zone">
      <img v-if="previewUrl" :src="previewUrl" class="import-preview" alt="Aperçu de l’image" data-test="import-preview" />
      <input type="file" aria-label="Importer une image" accept="image/*" data-test="char-file" @change="file = ($event.target as HTMLInputElement).files?.[0] ?? null" />
      <p class="muted">Ou collez une image avec ⌘V / Ctrl+V.</p>
    </div>
    <select v-else v-model="assetId" data-test="char-asset" aria-label="Image du projet">
      <option value="">— choisir —</option>
      <option v-for="a in images" :key="a.id" :value="a.id">{{ a.path.split('/').pop() }}</option>
    </select>
    <UiBadge v-if="error" data-test="error" tone="danger" role="alert">{{ error }}</UiBadge>
    <div class="row justify-end">
      <UiButton @click="emit('close')">Annuler</UiButton>
      <UiButton data-test="char-create" variant="primary" :disabled="busy" @click="create">Créer</UiButton>
    </div>
  </UiDialog>
</template>

<style scoped>
.import-zone { display: grid; gap: .5rem; justify-items: start; }
.import-preview { max-width: 100%; max-height: 12rem; border-radius: var(--radius-control); object-fit: contain; background: var(--color-surface); }
</style>
