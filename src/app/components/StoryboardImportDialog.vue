<script setup lang="ts">
import { computed, ref } from 'vue'
import type { StepDraft } from '../../storage/types'
import { validateStoryboardJson } from '../services/storyboards'
import { useWorkspace } from '../stores/workspace'
import UiButton from './ui/UiButton.vue'
import UiDialog from './ui/UiDialog.vue'

const props = defineProps<{ projectId: string; replace?: boolean; hasTakes?: boolean }>()
const emit = defineEmits<{ close: []; imported: [steps: StepDraft[], name: string] }>()
const repo = useWorkspace().repos!
const text = ref('')
const name = ref('Storyboard importé')
const fileError = ref('')
const report = computed(() => text.value.trim() ? validateStoryboardJson(text.value, repo, props.projectId) : null)

async function readFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  fileError.value = ''
  try {
    text.value = await file.text()
    name.value = file.name.replace(/\.json$/i, '')
  } catch { fileError.value = 'Le fichier JSON est illisible.' }
  input.value = ''
}

function submit() {
  if (!report.value || report.value.errors.length) return
  emit('imported', report.value.steps, name.value)
}
</script>

<template>
  <UiDialog title="Importer JSON" @close="emit('close')">
    <input type="file" accept=".json,application/json" aria-label="Fichier JSON des étapes" @change="readFile" />
    <textarea v-model="text" rows="6" aria-label="JSON des étapes" placeholder="Collez le JSON des étapes…" />
    <p v-if="fileError" class="detail-error" role="alert">{{ fileError }}</p>
    <template v-if="report">
      <div v-if="report.errors.length" class="import-report detail-error" role="alert">
        <p>Corrigez les erreurs avant l’import.</p>
        <ul><li v-for="error in report.errors" :key="error">{{ error }}</li></ul>
      </div>
      <div v-if="report.missing.length" class="import-report warning">
        <p>Les références suivantes seront à compléter.</p>
        <ul><li v-for="warning in report.missing" :key="warning">{{ warning }}</li></ul>
      </div>
    </template>
    <p v-if="replace" class="muted">L’import remplacera les étapes existantes. <span v-if="hasTakes">Leurs prises resteront dans la galerie et seront dissociées du storyboard.</span></p>
    <div class="row justify-end flex-wrap">
      <UiButton @click="emit('close')">Annuler</UiButton>
      <UiButton variant="primary" :disabled="!report || !!report.errors.length" data-test="storyboard-import-confirm" @click="submit">
        {{ report?.missing.length ? 'Importer quand même' : replace ? 'Remplacer les étapes' : 'Importer' }}
      </UiButton>
    </div>
  </UiDialog>
</template>

<style scoped>
.import-report { max-height: 10rem; overflow: auto; overflow-wrap: anywhere; }
.import-report ul { list-style: disc; padding-inline-start: 1.25rem; }
.warning { color: var(--color-warning); }
</style>
