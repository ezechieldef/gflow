<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { Ratio, StepDraft, StoryboardStep } from '../../storage/types'
import { safeName } from '../../storage/file-store'
import AppShell from '../components/AppShell.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import StoryboardImportDialog from '../components/StoryboardImportDialog.vue'
import StoryboardStepCard from '../components/StoryboardStepCard.vue'
import TaskPanel from '../components/TaskPanel.vue'
import UiButton from '../components/ui/UiButton.vue'
import UiIcon from '../components/ui/UiIcon.vue'
import UiSegmented from '../components/ui/UiSegmented.vue'
import { downloadBlob } from '../download'
import { exportStoryboardJson, montageFromStoryboard } from '../services/storyboards'
import { useTasks } from '../stores/tasks'
import { useWorkspace } from '../stores/workspace'

const route = useRoute()
const router = useRouter()
const pid = computed(() => String(route.params.pid))
const id = computed(() => String(route.params.sbid))
const tasks = useTasks()
const repo = useWorkspace().repos!
const project = computed(() => repo.getProject(pid.value))
const revision = ref(0)
const board = computed(() => {
  void revision.value
  const item = repo.editing.getStoryboard(id.value)
  return item?.projectId === pid.value ? item : null
})
const steps = computed(() => (revision.value, tasks.version, board.value ? repo.editing.listSteps(id.value) : []))
const takes = computed(() => new Map(steps.value.map(step => [step.id, repo.listTakes(step.id)])))
const allTakes = computed(() => [...takes.value.values()].flat())
const error = ref('')
const importing = ref(false)
const deleting = ref<StoryboardStep | 'board' | null>(null)
const busy = ref(new Set<string>())
const creatingMontage = ref(false)
const ratios = [['16:9', '16:9'], ['9:16', '9:16']] as const
const ratio = computed<Ratio>({ get: () => board.value?.ratio ?? '16:9', set: value => updateBoard(board.value!.name, value) })
watch(id, () => { error.value = ''; deleting.value = null; importing.value = false })
const deleteMessage = computed(() => {
  const item = deleting.value
  if (!item || item === 'board') return 'Déplacer ce storyboard dans la corbeille ?'
  const used = steps.value.filter(step => step.ingredients.some(ingredient => ingredient.type === 'step' && ingredient.refId === item.id))
  const impact = used.length ? `\nLes références de ces étapes seront à compléter :\n${used.map(step => `• ${step.position}. ${step.name}`).join('\n')}` : ''
  return `Supprimer l’étape « ${item.name} » ? Ses prises resteront dans la galerie.${impact}`
})

async function apply(action: () => unknown) {
  error.value = ''
  try { await action(); revision.value++ }
  catch (e) { error.value = (e as Error).message }
}
function updateBoard(name: string, newRatio: Ratio) {
  void apply(() => repo.editing.updateStoryboard(id.value, name, newRatio))
}
function saveStep(stepId: string, draft: StepDraft) {
  void apply(() => repo.editing.updateStep(stepId, draft))
}
async function generate(step: StoryboardStep, finalPrompt?: string) {
  if (busy.value.has(step.id)) return
  busy.value.add(step.id)
  try { await apply(() => tasks.service().submitStep(step.id, finalPrompt)) }
  finally { busy.value.delete(step.id) }
}
function importSteps(drafts: StepDraft[]) {
  void apply(() => {
    repo.editing.importSteps(pid.value, board.value!.name, drafts, id.value)
    importing.value = false
  })
}
function exportSteps() {
  const text = exportStoryboardJson(repo, id.value)
  downloadBlob(new Blob([text], { type: 'application/json' }), `${safeName(board.value!.name)}.json`)
}
async function createMontage() {
  if (creatingMontage.value) return
  creatingMontage.value = true
  const source = id.value
  try {
    await apply(async () => {
      const { id: montageId, skipped } = await montageFromStoryboard(repo, source)
      if (source === id.value) await router.push({ path: `/p/${pid.value}/montage/${montageId}`, state: { storyboardSkipped: skipped } })
    })
  } finally { creatingMontage.value = false }
}
function confirmDelete() {
  void apply(async () => {
    const item = deleting.value
    deleting.value = null
    if (item === 'board') {
      await repo.trash('storyboard', id.value)
      await router.push(`/p/${pid.value}/storyboards`)
    } else if (item) repo.editing.removeStep(item.id)
  })
}
</script>

<template>
  <AppShell :project-id="pid" :name="project?.name ?? ''" section="storyboards">
    <main class="detail-page">
      <RouterLink :to="`/p/${pid}/storyboards`" class="detail-back">← Storyboards</RouterLink>
      <template v-if="board">
        <header class="editor-header">
          <div class="board-identity">
            <h2>Storyboard</h2>
            <label class="detail-field">Nom <input :value="board.name" @change="updateBoard(($event.target as HTMLInputElement).value, ratio)" /></label>
            <UiSegmented v-model="ratio" :options="ratios" label="Format du storyboard" />
          </div>
          <div class="row flex-wrap">
            <UiButton @click="importing = true">Importer JSON</UiButton>
            <UiButton @click="exportSteps">Exporter JSON</UiButton>
            <UiButton variant="primary" :disabled="creatingMontage" @click="createMontage">Créer un montage</UiButton>
            <UiButton variant="danger" @click="deleting = 'board'">Supprimer le storyboard</UiButton>
          </div>
        </header>
        <p v-if="error" class="detail-error editor-error" role="alert">{{ error }}</p>
        <TaskPanel :generations="allTakes" />
        <div class="steps">
          <StoryboardStepCard v-for="step in steps" :key="step.id" :step="step" :steps="steps" :takes="takes.get(step.id) ?? []" :project-id="pid"
            @save="saveStep(step.id, $event)" @move="apply(() => repo.editing.moveStep(step.id, $event))" @remove="deleting = step"
            @retain="apply(() => repo.editing.retainTake(step.id, $event))" @generate="generate(step, $event)" />
          <p v-if="!steps.length" class="muted">Ce storyboard ne contient aucune étape.</p>
          <UiButton class="add-step" @click="apply(() => repo.editing.addStep(id))"><UiIcon name="plus" /> Ajouter une étape</UiButton>
        </div>
        <StoryboardImportDialog v-if="importing" :project-id="pid" replace :has-takes="!!allTakes.length" @close="importing = false" @imported="importSteps" />
        <ConfirmDialog v-if="deleting" :message="deleteMessage" confirm-label="Supprimer" @cancel="deleting = null" @confirm="confirmDelete" />
      </template>
      <p v-else class="muted">Storyboard introuvable.</p>
    </main>
  </AppShell>
</template>

<style scoped>
.editor-header { display: flex; align-items: end; justify-content: space-between; flex-wrap: wrap; gap: 1rem; border-bottom: 1px solid var(--color-outline); padding-bottom: 1rem; }
.board-identity { display: grid; gap: .45rem; min-width: min(100%, 18rem); justify-items: start; }
.board-identity label { width: 100%; }
.steps { display: grid; gap: 1rem; margin-top: 1rem; }
.add-step { justify-self: start; }
.editor-error { margin-block: .8rem; }
</style>
