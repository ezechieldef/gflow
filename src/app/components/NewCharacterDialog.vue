<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Ratio } from '../../storage/types'
import { createCharacterFromAsset, createCharacterFromPrompt } from '../services/characters'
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
        const r = await proj.importFiles(file.value ? [file.value] : [])
        if (!r.added) throw new Error('Choisissez une image à importer.')
        chosen = ws.repos!.listAssets(props.projectId).find(a => a.origin === 'import')!.id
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
  <div class="overlay" role="dialog" aria-modal="true">
    <div class="card box">
      <h2>Nouveau personnage</h2>
      <input v-model="name" data-test="char-name" placeholder="Nom" />
      <div class="row">
        <button data-test="mode-prompt" :class="{ primary: mode === 'prompt' }" @click="mode = 'prompt'">À partir d’un prompt</button>
        <button data-test="mode-import" :class="{ primary: mode === 'import' }" @click="mode = 'import'">Importer</button>
        <button data-test="mode-asset" :class="{ primary: mode === 'asset' }" @click="mode = 'asset'">Image du projet</button>
      </div>
      <template v-if="mode === 'prompt'">
        <textarea v-model="prompt" data-test="char-prompt" placeholder="Décrivez le personnage (le portrait puis le corps seront générés)" />
        <select v-model="ratio"><option value="9:16">9:16</option><option value="16:9">16:9</option></select>
      </template>
      <input v-else-if="mode === 'import'" type="file" accept="image/*" @change="file = ($event.target as HTMLInputElement).files?.[0] ?? null" />
      <select v-else v-model="assetId" data-test="char-asset">
        <option value="">— choisir —</option>
        <option v-for="a in images" :key="a.id" :value="a.id">{{ a.path.split('/').pop() }}</option>
      </select>
      <p v-if="error" data-test="error" class="badge err">{{ error }}</p>
      <div class="row" style="justify-content: flex-end">
        <button @click="emit('close')">Annuler</button>
        <button data-test="char-create" class="primary" :disabled="busy" @click="create">Créer</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.overlay { position: fixed; inset: 0; background: #000a; display: grid; place-items: center; z-index: 40; }
.box { width: 460px; display: grid; gap: .7rem; }
</style>
