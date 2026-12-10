<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { Generation, VideoRatio, StepDraft, StoryboardStep } from '../../storage/types'
import { safeName } from '../../storage/file-store'
import AppShell from '../components/AppShell.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import StoryboardImportDialog from '../components/StoryboardImportDialog.vue'
import StoryboardStepCard from '../components/StoryboardStepCard.vue'
import TaskPanel from '../components/TaskPanel.vue'
import UiButton from '../components/ui/UiButton.vue'
import UiIcon from '../components/ui/UiIcon.vue'
import UiMenu from '../components/ui/UiMenu.vue'
import UiSegmented from '../components/ui/UiSegmented.vue'
import UiTopBar from '../components/ui/UiTopBar.vue'
import { downloadBlob } from '../download'
import { assetTrashMessage } from '../services/asset-usage'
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
const deletingTake = ref<{ stepId: string; take: Generation } | null>(null)
const takeMessage = computed(() => {
  const take = deletingTake.value?.take
  const usages = take?.assetId ? repo.assetUsages(take.assetId).filter(u => !(u.kind === 'generation' && u.id === take.id)) : []
  return assetTrashMessage(usages, 'Déplacer cette prise dans la corbeille ?')
})
function confirmDeleteTake() {
  void apply(async () => {
    const target = deletingTake.value
    deletingTake.value = null
    if (!target) return
    repo.editing.releaseTake(target.stepId, target.take.id)
    if (target.take.assetId) await repo.trashAsset(target.take.assetId)
    await repo.trash('generation', target.take.id)
  })
}
const creatingMontage = ref(false)
const ratios = [['16:9', '16:9'], ['9:16', '9:16']] as const
const ratio = computed<VideoRatio>({ get: () => board.value?.ratio ?? '16:9', set: value => updateBoard(board.value!.name, value) })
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
function updateBoard(name: string, newRatio: VideoRatio) {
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
  <AppShell :project-id="pid" :name="project?.name ?? ''" section="storyboards" detail>
    <main class="detail-screen">
      <UiTopBar :back-to="`/p/${pid}/storyboards`" back-label="Retour aux storyboards">
        <template #title>
          <input v-if="board" class="name-input" :value="board.name" aria-label="Nom du storyboard" @change="updateBoard(($event.target as HTMLInputElement).value, ratio)" />
          <span v-else>Storyboard</span>
        </template>
        <template v-if="board">
          <UiSegmented v-model="ratio" :options="ratios" label="Format du storyboard" />
          <UiMenu label="Plus d’actions" icon="more">
            <button type="button" role="menuitem" @click="importing = true">Importer JSON</button>
            <button type="button" role="menuitem" @click="exportSteps">Exporter JSON</button>
            <button type="button" role="menuitem" class="danger" @click="deleting = 'board'">Supprimer le storyboard</button>
          </UiMenu>
          <UiButton variant="primary" :disabled="creatingMontage" @click="createMontage">Créer un montage</UiButton>
        </template>
      </UiTopBar>
      <div class="detail-body">
        <template v-if="board">
          <p v-if="error" class="detail-error editor-error" role="alert">{{ error }}</p>
          <TaskPanel :generations="allTakes" />
          <div class="steps">
            <StoryboardStepCard v-for="step in steps" :key="step.id" :step="step" :steps="steps" :takes="takes.get(step.id) ?? []" :project-id="pid"
              @save="saveStep(step.id, $event)" @move="apply(() => repo.editing.moveStep(step.id, $event))" @remove="deleting = step"
              @retain="apply(() => repo.editing.retainTake(step.id, $event))" @remove-take="deletingTake = { stepId: step.id, take: $event }" @generate="generate(step, $event)" />
            <p v-if="!steps.length" class="muted">Ce storyboard ne contient aucune étape.</p>
            <button type="button" class="add-step" @click="apply(() => repo.editing.addStep(id))"><UiIcon name="plus" /> Ajouter une étape</button>
          </div>
          <StoryboardImportDialog v-if="importing" :project-id="pid" replace :has-takes="!!allTakes.length" @close="importing = false" @imported="importSteps" />
          <ConfirmDialog v-if="deletingTake" :message="takeMessage" confirm-label="Supprimer la prise" @cancel="deletingTake = null" @confirm="confirmDeleteTake" />
          <ConfirmDialog v-if="deleting" :message="deleteMessage" confirm-label="Supprimer" @cancel="deleting = null" @confirm="confirmDelete" />
        </template>
        <p v-else class="muted">Storyboard introuvable.</p>
      </div>
    </main>
  </AppShell>
</template>

<style scoped>
.detail-screen { flex: 1; min-width: 0; }
.detail-body { width: min(100%, 64rem); margin-inline: auto; padding: 0 clamp(.85rem, 2.6vw, 2rem) 3rem; }
.name-input { width: min(100%, 24rem); padding: .3rem .6rem; background: transparent; font-size: 1.125rem; font-weight: 500; }
.name-input:hover:not(:disabled), .name-input:focus { background: var(--color-surface); }
.steps { display: grid; gap: 1rem; margin-top: 1rem; }
.add-step { display: flex; align-items: center; justify-content: center; gap: .5rem; min-height: 64px; border-radius: var(--radius-panel); background: transparent; outline: 1px dashed #ffffff26; outline-offset: -1px; color: var(--color-subtle); }
.add-step:hover:not(:disabled) { background: var(--color-surface); color: var(--color-ink); }
.editor-error { margin-block: .8rem; }
.danger { color: var(--color-critical); }
</style>
