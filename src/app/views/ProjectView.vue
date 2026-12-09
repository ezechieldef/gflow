<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import MediaCard from '../components/MediaCard.vue'
import UiBadge from '../components/ui/UiBadge.vue'
import UiButton from '../components/ui/UiButton.vue'
import UiIcon from '../components/ui/UiIcon.vue'
import UiSegmented from '../components/ui/UiSegmented.vue'
import type { MediaKind } from '../../storage/types'
import PromptBar from '../components/PromptBar.vue'
import AppShell from '../components/AppShell.vue'
import TaskPanel from '../components/TaskPanel.vue'
import NewCharacterDialog from '../components/NewCharacterDialog.vue'
import EditingList from '../components/EditingList.vue'
import TrashView from '../components/TrashView.vue'
import { useProject } from '../stores/project'
import { useWorkspace } from '../stores/workspace'
import { assetTrashMessage } from '../services/asset-usage'
import { useTasks } from '../stores/tasks'
import type { SubmitInput } from '../services/generation-service'

const route = useRoute()
const pid = computed(() => String(route.params.pid))
const section = computed(() => String(route.params.section ?? 'all'))
const proj = useProject(() => pid.value)
const tasks = useTasks()
const repo = useWorkspace().repos!
const error = ref<string | null>(null)
const notice = ref<string | null>(null)
const deletingAsset = ref<string | null>(null)
const deleteMessage = computed(() => assetTrashMessage(
  deletingAsset.value ? repo.assetUsages(deletingAsset.value) : [], 'Déplacer ce fichier dans la corbeille ?',
))
async function trashMedia() {
  const id = deletingAsset.value
  if (!id) return
  deletingAsset.value = null
  error.value = null
  try { await repo.trashAsset(id); proj.refresh() }
  catch (e) { error.value = (e as Error).message }
}
const dialog = ref(false)
const router = useRouter()
function created(id: string) {
  dialog.value = false
  proj.refresh()
  void router.push(`/p/${pid.value}/character/${id}`)
}

async function onSubmit(input: SubmitInput) {
  error.value = null
  try {
    await tasks.submit(input)
    proj.refresh()
  } catch (e) {
    error.value = (e as Error).message
  }
}

async function onFiles(files: FileList | File[] | null) {
  if (!files) return
  notice.value = null
  error.value = null
  try {
    const r = await proj.importFiles([...files])
    notice.value = r.skipped.length ? `Ignoré (type non pris en charge) : ${r.skipped.join(', ')}` : null
  } catch (e) {
    error.value = (e as Error).message
    proj.refresh()
  }
}
const show = (s: string) => section.value === 'all' || section.value === s
const filters = [['all', 'Tout'], ['image', 'Images'], ['video', 'Vidéos']] as const
const filter = ref<MediaKind | 'all'>('all')
const order = ref<'recent' | 'oldest'>('recent')
const library = computed(() => ({
  characters: proj.characters.value, assets: proj.assets.value,
}))
const imports = computed(() => proj.assets.value.filter(a => a.origin === 'import' || a.origin === 'montage'))
const galleryItems = computed(() => [
  ...(show('generations') ? proj.generations.value : []),
  ...(show('imports') ? imports.value : []),
])
const imageCount = computed(() => galleryItems.value.filter(item => item.type === 'image').length)
const videoCount = computed(() => galleryItems.value.length - imageCount.value)

function visible<T extends { type: MediaKind }>(items: T[]) {
  const matching = items.filter(item => filter.value === 'all' || item.type === filter.value)
  return order.value === 'recent' ? matching : matching.reverse()
}
const generations = computed(() => visible(proj.generations.value))
const importedMedia = computed(() => visible(imports.value))
const pendingRetries = ref(new Set<string>())

async function retry(id: string) {
  if (pendingRetries.value.has(id)) return
  pendingRetries.value.add(id)
  error.value = null
  try {
    await tasks.retry(id)
    proj.refresh()
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    pendingRetries.value.delete(id)
  }
}
</script>

<template>
  <AppShell :project-id="pid" :name="proj.project.value?.name ?? ''" :section="section">
    <main class="main">
      <div v-if="proj.project.value" class="content">
        <div v-if="show('generations') || show('imports')" class="gallery-header">
          <div class="gallery-heading">
            <h2 v-if="section === 'all'">Galerie</h2>
            <h2 v-else>{{ show('generations') ? 'Générations' : 'Importations' }}</h2>
            <p class="muted" aria-live="polite">{{ imageCount }} {{ imageCount === 1 ? 'image' : 'images' }} · {{ videoCount }} {{ videoCount === 1 ? 'vidéo' : 'vidéos' }}</p>
          </div>
          <div class="row flex-wrap">
            <UiSegmented v-model="filter" :options="filters" label="Filtrer les médias" data-test="media-filter" />
            <select v-model="order" class="gallery-sort" aria-label="Ordre des médias" data-test="media-sort">
              <option value="recent">Plus récents</option>
              <option value="oldest">Plus anciens</option>
            </select>
          </div>
        </div>
        <section v-if="show('generations')" aria-label="Générations">
          <h2 v-if="section === 'all'" class="section-title">Générations</h2>
          <p v-if="!proj.generations.value.length" class="gallery-empty"><UiIcon name="spark" /> Aucune génération pour l’instant.</p>
          <p v-else-if="!generations.length" class="gallery-empty"><UiIcon name="gallery" /> Aucune génération pour ce filtre.</p>
          <div v-else class="media-columns">
            <article v-for="g in generations" :key="g.id" class="gallery-tile" data-test="generation-card">
              <router-link :to="`/p/${pid}/generation/${g.id}`" class="media-link">
                <MediaCard :asset-id="g.assetId" :type="g.type" :ratio="g.settings.ratio" :status="g.status" :label="g.prompt || '(ingrédients seuls)'" />
              </router-link>
              <UiButton v-if="g.status === 'échec'" variant="danger" class="retry" :disabled="pendingRetries.has(g.id)" @click="retry(g.id)">Relancer</UiButton>
            </article>
          </div>
        </section>
        <section v-if="show('imports')" aria-label="Importations">
          <h2 v-if="section === 'all'" class="section-title">Importations</h2>
          <label class="drop" @dragover.prevent @drop.prevent="onFiles($event.dataTransfer?.files ?? null)">
            <UiIcon name="upload" />
            <span>Glissez des images ou vidéos ici, ou</span>
            <input type="file" multiple accept="image/*,video/*" data-test="import-input" aria-label="Importer des images ou vidéos" @change="onFiles(($event.target as HTMLInputElement).files); ($event.target as HTMLInputElement).value = ''" />
          </label>
          <UiBadge v-if="notice" tone="warning" role="status">{{ notice }}</UiBadge>
          <p v-if="imports.length && !importedMedia.length" class="gallery-empty"><UiIcon name="gallery" /> Aucune importation pour ce filtre.</p>
          <div v-if="importedMedia.length" class="media-columns import-media">
            <div v-for="a in importedMedia" :key="a.id" class="gallery-tile" data-test="import-card">
              <MediaCard :asset="a" :label="a.path.split('/').pop()" />
              <div class="row justify-between flex-wrap media-actions">
                <UiBadge v-if="a.origin === 'montage'">Export montage</UiBadge>
                <UiButton variant="icon" :aria-label="`Supprimer ${a.path.split('/').pop()}`" @click="deletingAsset = a.id"><UiIcon name="trash" /></UiButton>
              </div>
            </div>
          </div>
        </section>
        <section v-if="show('characters')" aria-label="Personnages">
          <div class="section-header"><h2>Personnages</h2><UiButton data-test="new-character" @click="dialog = true">+ Nouveau personnage</UiButton></div>
          <p v-if="!proj.characters.value.length" class="gallery-empty"><UiIcon name="person" /> Aucun personnage pour l’instant.</p>
          <div v-else class="media-columns">
            <router-link v-for="c in proj.characters.value" :key="c.id" :to="`/p/${pid}/character/${c.id}`" class="gallery-tile media-link">
              <MediaCard :asset-id="c.portraitAssetId" :label="c.name" placeholder="person" />
            </router-link>
          </div>
        </section>
        <EditingList v-if="section === 'storyboards' || section === 'montages'" :key="pid + section" :project-id="pid" :kind="section" />
        <TrashView v-if="section === 'trash'" :project-id="pid" @changed="proj.refresh()" />
      </div>
      <p v-else class="content muted">Projet introuvable.</p>

      <ConfirmDialog v-if="deletingAsset" :message="deleteMessage" confirm-label="Supprimer" @cancel="deletingAsset = null" @confirm="trashMedia" />
      <NewCharacterDialog v-if="dialog" :project-id="pid" @created="created" @close="dialog = false" />

      <footer v-if="proj.project.value" class="composer-dock">
        <UiBadge v-if="error" data-test="error" tone="danger" role="alert">{{ error }}</UiBadge>
        <TaskPanel :generations="proj.generations.value" />
        <PromptBar :key="pid" :project-id="pid" :library="library" @submit="onSubmit" />
      </footer>
    </main>
  </AppShell>
</template>

<style scoped>
.main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.content { flex: 1; padding: clamp(.85rem, 2.6vw, 2.25rem); display: grid; gap: 1.65rem; align-content: start; }
.gallery-header, .section-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: .65rem; }
.gallery-header { padding-bottom: 1rem; border-bottom: 1px solid var(--color-outline); }
.gallery-heading h2 { font-size: 1.75rem; margin: 0; }
.gallery-heading p { margin-top: .2rem; font-size: .8125rem; }
.gallery-sort { width: auto; min-height: 38px; font-size: .8125rem; }
.section-header, .section-title { margin-bottom: .75rem; }
.section-header h2 { margin: 0; }
.media-columns { columns: 16rem; column-gap: .85rem; }
.gallery-tile { width: 100%; display: flow-root; break-inside: avoid; margin-bottom: .85rem; padding: .35rem; color: var(--color-ink); background: var(--color-surface); border: 1px solid var(--color-outline); border-radius: var(--radius-panel); }
.gallery-tile:hover { border-color: var(--color-subtle); }
.media-link { display: block; border-radius: .8rem; }
.retry { margin: .35rem .3rem .1rem; }
.drop, .gallery-empty { display: flex; align-items: center; flex-wrap: wrap; min-height: 70px; gap: .65rem; padding: .85rem 1rem; border: 1px dashed var(--color-outline); border-radius: var(--radius-panel); color: var(--color-subtle); }
.drop svg, .gallery-empty svg { color: var(--color-violet); flex: none; }
.drop input { width: auto; max-width: 100%; margin-inline-start: auto; font-size: .8125rem; }
.media-actions { padding-inline: .25rem; }
.media-actions button { margin-inline-start: auto; }
.import-media { margin-top: .8rem; }
.composer-dock { position: sticky; bottom: 0; z-index: 2; width: min(100%, 53rem); align-self: center; padding: .5rem clamp(.5rem, 2.6vw, 1.5rem) 1rem; display: grid; gap: .4rem; pointer-events: none; }
.composer-dock > :deep(*) { pointer-events: auto; }
</style>
