<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { VideoRatio, StepDraft } from '../../storage/types'
import { formatTimelineTime } from '../services/timeline'
import { useWorkspace } from '../stores/workspace'
import StoryboardImportDialog from './StoryboardImportDialog.vue'
import UiButton from './ui/UiButton.vue'
import UiDialog from './ui/UiDialog.vue'
import UiIcon from './ui/UiIcon.vue'
import UiInput from './ui/UiInput.vue'
import UiMenu from './ui/UiMenu.vue'
import MediaCard from './MediaCard.vue'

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
const ratio = ref<VideoRatio>('16:9')
const error = ref('')

function coverOf(id: string): string | null {
  if (isBoard.value) {
    for (const step of repo.editing.listSteps(id)) { const a = repo.editing.retainedAsset(step); if (a) return a.id }
    return null
  }
  return repo.editing.listClips(id)[0]?.assetId ?? null
}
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
    <p v-if="error" class="detail-error" role="alert">{{ error }}</p>
    <div class="editing-items">
      <button type="button" class="editing-tile new" data-test="new-editing-item" @click="creating = true">
        <UiIcon name="plus" /><span>{{ isBoard ? 'Nouveau storyboard' : 'Nouveau montage' }}</span>
      </button>
      <template v-if="isBoard">
        <RouterLink v-for="item in boards" :key="item.id" :to="`/p/${projectId}/storyboard/${item.id}`" class="editing-tile">
          <MediaCard :asset-id="coverOf(item.id)" mode="cover" placeholder="folder" />
          <span class="tile-icon" v-if="!coverOf(item.id)"><UiIcon name="storyboard" /></span>
          <span class="tile-info"><strong>{{ item.name }}</strong><span>{{ item.stepCount }} {{ item.stepCount === 1 ? 'étape' : 'étapes' }} · {{ item.generatedCount }} {{ item.generatedCount === 1 ? 'générée' : 'générées' }}</span></span>
        </RouterLink>
      </template>
      <template v-else>
        <RouterLink v-for="item in montages" :key="item.id" :to="`/p/${projectId}/montage/${item.id}`" class="editing-tile">
          <MediaCard :asset-id="coverOf(item.id)" mode="cover" placeholder="folder" />
          <span class="tile-icon" v-if="!coverOf(item.id)"><UiIcon name="montage" /></span>
          <span class="tile-info"><strong>{{ item.name }}</strong><span>{{ formatTimelineTime(item.duration) }} · {{ item.clipCount }} {{ item.clipCount === 1 ? 'clip' : 'clips' }}</span></span>
        </RouterLink>
      </template>
    </div>
    <div v-if="isBoard" class="more">
      <UiMenu label="Plus d’actions" icon="more" align="start">
        <button type="button" role="menuitem" @click="importing = true">Importer JSON</button>
      </UiMenu>
    </div>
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
.editing-items { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr)); gap: 16px; }
.editing-tile { position: relative; display: block; aspect-ratio: 16 / 9; overflow: hidden; border-radius: var(--radius-panel); background: var(--color-surface); color: var(--color-ink); overflow-wrap: anywhere; }
.editing-tile.new { display: grid; place-content: center; justify-items: center; gap: .4rem; width: 100%; padding: 0; color: var(--color-subtle); }
.editing-tile.new:hover:not(:disabled) { background: var(--color-raised); color: var(--color-ink); }
.editing-tile svg { width: 24px; height: 24px; }
.tile-icon { position: absolute; inset: 0; display: grid; place-items: center; color: var(--color-subtle); pointer-events: none; }
.tile-info { position: absolute; inset: auto 0 0; display: grid; gap: .1rem; padding: 1.8rem .85rem .7rem; background: linear-gradient(transparent, #000c); opacity: 0; transition: opacity 180ms ease; font-size: .75rem; color: var(--color-subtle); }
.tile-info strong { color: var(--color-ink); font-size: .9375rem; font-weight: 500; }
.editing-tile:hover .tile-info, .editing-tile:focus-visible .tile-info { opacity: 1; }
.editing-tile:not(:has(.media-frame img, .media-frame video)) .tile-info { opacity: 1; background: none; }
.more { position: absolute; top: .6rem; right: clamp(.5rem, 2.6vw, 2rem); }
</style>
