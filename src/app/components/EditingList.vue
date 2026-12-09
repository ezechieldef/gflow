<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { Ratio, StepDraft } from '../../storage/types'
import { formatTimelineTime } from '../services/timeline'
import { useWorkspace } from '../stores/workspace'
import StoryboardImportDialog from './StoryboardImportDialog.vue'
import UiButton from './ui/UiButton.vue'
import UiDialog from './ui/UiDialog.vue'
import UiIcon from './ui/UiIcon.vue'
import UiInput from './ui/UiInput.vue'

const props = defineProps<{ projectId: string; kind: 'storyboards' | 'montages' }>()
const repo = useWorkspace().repos!
const router = useRouter()
const boards = computed(() => repo.editing.listStoryboards(props.projectId))
const montages = computed(() => repo.editing.listMontages(props.projectId))
const isBoard = computed(() => props.kind === 'storyboards')
const label = computed(() => isBoard.value ? 'Storyboard' : 'Montage')
const creating = ref(false)
const importing = ref(false)
const name = ref('')
const ratio = ref<Ratio>('16:9')
const error = ref('')

function open(id: string) {
  const type = isBoard.value ? 'storyboard' : 'montage'
  void router.push(`/p/${props.projectId}/${type}/${id}`)
}
function create() {
  if (!name.value.trim()) return
  const id = isBoard.value
    ? repo.editing.createStoryboard(props.projectId, name.value, ratio.value)
    : repo.editing.createMontage(props.projectId, name.value, ratio.value)
  creating.value = false
  open(id)
}
function importSteps(steps: StepDraft[], title: string) {
  error.value = ''
  try {
    const id = repo.editing.importSteps(props.projectId, title, steps)
    importing.value = false
    open(id)
  } catch (e) { importing.value = false; error.value = (e as Error).message }
}
</script>

<template>
  <section>
    <header class="row justify-between flex-wrap mb-4">
      <h2>{{ label }}s</h2>
      <div class="row flex-wrap">
        <UiButton v-if="isBoard" @click="importing = true">Importer JSON</UiButton>
        <UiButton variant="primary" data-test="new-editing-item" @click="creating = true">
          <UiIcon name="plus" /> {{ isBoard ? 'Nouveau storyboard' : 'Nouveau montage' }}
        </UiButton>
      </div>
    </header>
    <p v-if="error" class="detail-error" role="alert">{{ error }}</p>
    <div v-if="isBoard ? boards.length : montages.length" class="editing-items">
      <template v-if="isBoard">
        <RouterLink v-for="item in boards" :key="item.id" :to="`/p/${projectId}/storyboard/${item.id}`" class="editing-tile">
          <UiIcon name="storyboard" />
          <strong>{{ item.name }}</strong>
          <span class="muted">{{ item.stepCount }} {{ item.stepCount === 1 ? 'étape' : 'étapes' }} · {{ item.generatedCount }} {{ item.generatedCount === 1 ? 'générée' : 'générées' }}</span>
        </RouterLink>
      </template>
      <template v-else>
        <RouterLink v-for="item in montages" :key="item.id" :to="`/p/${projectId}/montage/${item.id}`" class="editing-tile">
          <UiIcon name="montage" />
          <strong>{{ item.name }}</strong>
          <span class="muted">{{ formatTimelineTime(item.duration) }} · {{ item.clipCount }} {{ item.clipCount === 1 ? 'clip' : 'clips' }}</span>
        </RouterLink>
      </template>
    </div>
    <p v-else class="editing-empty muted"><UiIcon :name="isBoard ? 'storyboard' : 'montage'" /> {{ isBoard ? 'Aucun storyboard pour l’instant.' : 'Aucun montage pour l’instant.' }}</p>
    <UiDialog v-if="creating" :title="isBoard ? 'Nouveau storyboard' : 'Nouveau montage'" @close="creating = false">
      <UiInput v-model="name" aria-label="Nom" placeholder="Nom" autofocus @keydown.enter="create" />
      <label class="detail-field">Format
        <select v-model="ratio"><option value="16:9">16:9</option><option value="9:16">9:16</option></select>
      </label>
      <div class="row justify-end"><UiButton @click="creating = false">Annuler</UiButton><UiButton variant="primary" :disabled="!name.trim()" @click="create">Créer</UiButton></div>
    </UiDialog>
    <StoryboardImportDialog v-if="importing" :project-id="projectId" @close="importing = false" @imported="importSteps" />
  </section>
</template>

<style scoped>
.editing-items { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 14rem), 1fr)); gap: .8rem; }
.editing-tile, .editing-empty { display: grid; justify-items: start; gap: .5rem; padding: 1rem; border: 1px solid var(--color-outline); border-radius: var(--radius-panel); }
.editing-tile { background: var(--color-surface); color: var(--color-ink); overflow-wrap: anywhere; }
.editing-tile:hover { border-color: var(--color-violet); }
.editing-tile svg, .editing-empty svg { color: var(--color-violet); }
.editing-empty { display: flex; align-items: center; border-style: dashed; }
</style>
