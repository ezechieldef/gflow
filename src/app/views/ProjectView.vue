<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import MediaCard from '../components/MediaCard.vue'
import UiBadge from '../components/ui/UiBadge.vue'
import UiButton from '../components/ui/UiButton.vue'
import UiIcon from '../components/ui/UiIcon.vue'
import UiMenu from '../components/ui/UiMenu.vue'
import UiSegmented from '../components/ui/UiSegmented.vue'
import type { Asset, Character, Generation, MediaKind } from '../../storage/types'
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
import { downloadAsset } from '../download'
import { formatRatio } from '../format'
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

const composer = useTemplateRef<InstanceType<typeof PromptBar>>('composer')
const fileInput = useTemplateRef<HTMLInputElement>('fileInput')

// Importe des fichiers ; `attach` les ajoute ensuite comme ingrédients du prompt en cours.
async function onFiles(files: FileList | File[] | null, attach = false) {
  if (!files || !files.length) return
  notice.value = null
  error.value = null
  const before = new Set(proj.assets.value.map(a => a.id))
  try {
    const r = await proj.importFiles([...files])
    notice.value = r.skipped.length ? `Ignoré (type non pris en charge) : ${r.skipped.join(', ')}` : null
  } catch (e) {
    error.value = (e as Error).message
    proj.refresh()
  }
  if (attach) composer.value?.addAssets(proj.assets.value.filter(a => !before.has(a.id)).map(a => a.id))
}

// --- Galerie ---
const filters = [['all', 'Tout'], ['image', 'Images'], ['video', 'Vidéos']] as const
const orders = [['recent', 'Plus récents'], ['oldest', 'Plus anciens']] as const
const filter = ref<MediaKind | 'all'>('all')
const order = ref<'recent' | 'oldest'>('recent')
const query = ref('')
const effectiveFilter = computed(() => section.value === 'videos' ? 'video' : filter.value)
const hasComposer = computed(() => ['all', 'videos', 'generations', 'imports', 'characters'].includes(section.value))
const isGallery = computed(() => ['all', 'videos', 'generations', 'imports', 'characters'].includes(section.value))
const library = computed(() => ({ characters: proj.characters.value, assets: proj.assets.value }))

type Tile =
  | { key: string; kind: 'generation'; at: number; ratio: number; name: string; type: MediaKind; item: Generation }
  | { key: string; kind: 'import'; at: number; ratio: number; name: string; type: MediaKind; item: Asset }
  | { key: string; kind: 'character'; at: number; ratio: number; name: string; type: MediaKind; item: Character }

function ratioNumber(text: string | undefined, fallback: number) {
  const [w, h] = (text ?? '').split(':').map(Number)
  return w > 0 && h > 0 ? w / h : fallback
}
const base = computed<Tile[]>(() => {
  const s = section.value
  const all = s === 'all' || s === 'videos'
  const out: Tile[] = []
  if (all || s === 'generations') for (const g of proj.generations.value) {
    const asset = g.assetId ? repo.getAsset(g.assetId) : null
    out.push({ key: g.id, kind: 'generation', at: g.createdAt, type: g.type, name: g.prompt, item: g,
      ratio: ratioNumber(formatRatio(asset, g.settings.ratio), 16 / 9) })
  }
  if (all || s === 'imports') for (const a of proj.assets.value) {
    if (a.origin !== 'import' && a.origin !== 'montage') continue
    out.push({ key: a.id, kind: 'import', at: a.createdAt, type: a.type, name: a.path.split('/').pop() ?? '', item: a, ratio: ratioNumber(formatRatio(a), 4 / 3) })
  }
  if (s === 'all' || s === 'characters') for (const c of proj.characters.value) {
    out.push({ key: c.id, kind: 'character', at: c.createdAt, type: 'image', name: c.name, item: c, ratio: 3 / 4 })
  }
  return out
})
const tiles = computed(() => {
  const q = query.value.trim().toLowerCase()
  const matching = base.value
    .filter(t => t.kind === 'character' ? effectiveFilter.value === 'all' : effectiveFilter.value === 'all' || t.type === effectiveFilter.value)
    .filter(t => !q || t.name.toLowerCase().includes(q))
    .sort((a, b) => b.at - a.at)
  return order.value === 'recent' ? matching : matching.reverse()
})
const emptyText = computed(() => base.value.length === 0
  ? (section.value === 'characters' ? 'Aucun personnage pour l’instant.' : 'Rien ici pour l’instant. Décrivez ce que vous voulez créer, ou déposez des fichiers.')
  : 'Aucun résultat.')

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
async function download(assetId: string | null) {
  if (!assetId) return
  try { await downloadAsset(repo, assetId) } catch (e) { error.value = (e as Error).message }
}

// Dépôt de fichiers sur toute la galerie
const dragging = ref(false)
let dragDepth = 0
const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types?.includes('Files')
function onDragEnter(e: DragEvent) { if (isGallery.value && hasFiles(e)) { dragDepth++; dragging.value = true } }
function onDragLeave() { if (dragging.value && --dragDepth <= 0) { dragDepth = 0; dragging.value = false } }
function onDrop(e: DragEvent) {
  dragDepth = 0
  dragging.value = false
  if (isGallery.value) void onFiles(e.dataTransfer?.files ?? null, true)
}
const tileStyle = (t: Tile) => ({ '--r': String(t.ratio) })
const nameOf = (t: Tile) => t.name || '(ingrédients seuls)'
</script>

<template>
  <AppShell :project-id="pid" :name="proj.project.value?.name ?? ''" :section="section" @renamed="proj.refresh()">
    <template v-if="isGallery && section !== 'characters'" #toolbar>
      <label class="search glass-field">
        <UiIcon name="search" />
        <input v-model="query" type="search" data-test="search" placeholder="Rechercher…" aria-label="Rechercher dans la galerie" />
      </label>
      <UiMenu label="Filtrer et trier" icon="filter">
        <div class="menu-section">
          <UiSegmented v-model="filter" :options="filters" label="Filtrer les médias" data-test="media-filter" :class="{ locked: section === 'videos' }" />
          <UiSegmented v-model="order" :options="orders" label="Ordre des médias" data-test="media-sort" />
        </div>
        <button type="button" role="menuitem" data-test="menu-import" @click="fileInput?.click()"><UiIcon name="upload" /> Importer des fichiers</button>
      </UiMenu>
    </template>
    <main class="main" @dragenter="onDragEnter" @dragover.prevent @dragleave="onDragLeave" @drop.prevent="onDrop">
      <input ref="fileInput" class="sr-only" type="file" multiple accept="image/*,video/*" data-test="import-input" aria-label="Importer des images ou vidéos" tabindex="-1" @change="onFiles(($event.target as HTMLInputElement).files, true); ($event.target as HTMLInputElement).value = ''" />
      <div v-if="proj.project.value" class="content" :class="{ 'has-composer': hasComposer }">
        <section v-if="isGallery" aria-label="Galerie" class="gallery">
          <div v-if="section === 'characters' && !query" class="gallery-head">
            <UiButton data-test="new-character" variant="glass" @click="dialog = true"><UiIcon name="plus" /> Nouveau personnage</UiButton>
          </div>
          <p v-if="!tiles.length" class="gallery-empty">{{ emptyText }}</p>
          <div v-else class="grid">
            <article v-for="t in tiles" :key="t.kind + t.key" class="gallery-tile" :class="`tile-${t.kind}`" :style="tileStyle(t)"
              :data-test="t.kind === 'generation' ? 'generation-card' : t.kind === 'import' ? 'import-card' : 'character-card'">
              <template v-if="t.kind === 'generation'">
                <router-link :to="`/p/${pid}/generation/${t.item.id}`" class="media-link" :aria-label="nameOf(t)">
                  <MediaCard :asset-id="t.item.assetId" :type="t.item.type" :ratio="t.item.settings.ratio" :status="t.item.status" :label="nameOf(t)" />
                </router-link>
                <div class="tile-actions glass">
                  <UiMenu label="Actions" icon="more">
                    <button v-if="t.item.assetId" type="button" role="menuitem" @click="download(t.item.assetId)"><UiIcon name="download" /> Télécharger</button>
                    <button v-if="t.item.status === 'échec'" type="button" role="menuitem" :disabled="pendingRetries.has(t.item.id)" @click="retry(t.item.id)"><UiIcon name="retry" /> Relancer</button>
                    <router-link :to="`/p/${pid}/generation/${t.item.id}`" role="menuitem" class="menu-link">Ouvrir</router-link>
                  </UiMenu>
                </div>
                <UiButton v-if="t.item.status === 'échec'" variant="glass" class="retry" :disabled="pendingRetries.has(t.item.id)" @click="retry(t.item.id)"><UiIcon name="retry" /> Relancer</UiButton>
              </template>
              <template v-else-if="t.kind === 'import'">
                <MediaCard :asset="t.item" :label="t.name" />
                <UiBadge v-if="t.item.origin === 'montage'" class="origin">Export montage</UiBadge>
                <div class="tile-actions glass">
                  <UiMenu label="Actions" icon="more">
                    <button type="button" role="menuitem" @click="download(t.item.id)"><UiIcon name="download" /> Télécharger</button>
                    <button type="button" role="menuitem" class="danger" :aria-label="`Supprimer ${t.name}`" @click="deletingAsset = t.item.id"><UiIcon name="trash" /> Supprimer</button>
                  </UiMenu>
                </div>
              </template>
              <router-link v-else :to="`/p/${pid}/character/${t.item.id}`" class="media-link" :aria-label="t.name">
                <MediaCard :asset-id="t.item.portraitAssetId ?? t.item.bodyAssetId" :label="t.name" placeholder="person" />
                <span class="char-mark glass"><UiIcon name="person" /></span>
              </router-link>
            </article>
            <span class="grid-spacer" aria-hidden="true" />
          </div>
        </section>
        <EditingList v-if="section === 'storyboards' || section === 'montages'" :key="pid + section" :project-id="pid" :kind="section" />
        <TrashView v-if="section === 'trash'" :project-id="pid" @changed="proj.refresh()" />
      </div>
      <p v-else class="content muted">Projet introuvable.</p>

      <div v-if="dragging" class="drop-veil" aria-hidden="true"><UiIcon name="upload" /> Déposer pour importer</div>
      <ConfirmDialog v-if="deletingAsset" :message="deleteMessage" confirm-label="Supprimer" @cancel="deletingAsset = null" @confirm="trashMedia" />
      <NewCharacterDialog v-if="dialog" :project-id="pid" @created="created" @close="dialog = false" />

      <footer v-if="proj.project.value" class="composer-dock" :class="{ 'no-composer': !hasComposer }">
        <div class="toasts">
          <UiBadge v-if="error" data-test="error" tone="danger" role="alert">{{ error }}</UiBadge>
          <UiBadge v-if="notice" tone="warning" role="status">{{ notice }}</UiBadge>
          <TaskPanel :generations="proj.generations.value" />
        </div>
        <PromptBar v-if="hasComposer" ref="composer" :key="pid" :project-id="pid" :library="library" @submit="onSubmit" @import="onFiles($event, true)" />
      </footer>
    </main>
  </AppShell>
</template>

<style scoped>
.main { position: relative; flex: 1; display: flex; flex-direction: column; min-width: 0; }
.content { flex: 1; padding: .25rem clamp(.85rem, 2.6vw, 2rem) 1.5rem; display: grid; gap: 1.2rem; align-content: start; }
.content.has-composer { padding-bottom: 11rem; }
.search { display: flex; align-items: center; gap: .6rem; flex: 1; max-width: 34rem; margin-inline: auto; padding: 0 1rem; min-height: 44px; border-radius: 9999px; background: var(--color-surface); color: var(--color-subtle); }
.search:focus-within { background: var(--color-raised); outline: 2px solid #fff; }
.search svg { flex: none; width: 18px; height: 18px; }
.search input { background: transparent; padding: .5rem 0; min-height: 40px; outline: none !important; }
.search input::-webkit-search-cancel-button { filter: invert(1); }
.menu-section { display: grid; gap: .5rem; padding: .35rem; justify-items: start; }
.locked { opacity: .5; pointer-events: none; }
.menu-link { display: flex; align-items: center; min-height: 36px; padding: .4rem .7rem; border-radius: 10px; }
.menu-link:hover { background: var(--color-overlay); }
.danger { color: var(--color-critical); }
.gallery-head { margin-bottom: .75rem; }
.gallery-empty { display: grid; place-items: center; min-height: 40dvh; color: var(--color-subtle); text-align: center; }
.grid { display: flex; flex-wrap: wrap; gap: 16px; }
.grid-spacer { flex-grow: 999; }
.gallery-tile { position: relative; flex: calc(var(--r) * 100) 1 calc(var(--r) * 13rem); min-width: min(100%, 8rem); max-width: 100%; aspect-ratio: var(--r); border-radius: var(--radius-panel); overflow: hidden; background: var(--color-surface); }
.media-link { display: block; height: 100%; border-radius: var(--radius-panel); }
.tile-actions { position: absolute; top: .55rem; right: .55rem; z-index: 2; display: flex; border-radius: 9999px; opacity: 0; transition: opacity 180ms ease; }
.tile-actions :deep(.menu-trigger) { width: 32px; min-height: 32px; }
.gallery-tile:hover .tile-actions, .gallery-tile:focus-within .tile-actions { opacity: 1; }
.retry { position: absolute; left: 50%; bottom: .8rem; z-index: 2; transform: translateX(-50%); color: var(--color-critical); }
.origin { position: absolute; left: .55rem; bottom: .55rem; z-index: 2; }
.char-mark { position: absolute; top: .55rem; left: .55rem; display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; pointer-events: none; }
.char-mark svg { width: 15px; height: 15px; }
.drop-veil { position: absolute; inset: .5rem; z-index: 5; display: grid; place-content: center; justify-items: center; gap: .6rem; border-radius: var(--radius-panel); background: #000c; -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); font-size: 1.125rem; pointer-events: none; outline: 2px dashed #ffffff55; outline-offset: -8px; }
.drop-veil svg { width: 32px; height: 32px; }
.composer-dock { position: fixed; bottom: 0; right: 0; left: var(--rail-width, 0); z-index: 20; width: min(100% - 2rem, 56rem); margin-inline: auto; padding-bottom: 1rem; display: grid; gap: .5rem; pointer-events: none; }
.composer-dock > :deep(*) { pointer-events: auto; }
.toasts { display: grid; gap: .35rem; justify-items: center; }
</style>
