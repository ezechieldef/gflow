<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ratioBadge } from '../../media/probe'
import AddToMontageDialog from '../components/AddToMontageDialog.vue'
import AppShell from '../components/AppShell.vue'
import MediaCard from '../components/MediaCard.vue'
import UiBadge from '../components/ui/UiBadge.vue'
import UiButton from '../components/ui/UiButton.vue'
import UiIcon from '../components/ui/UiIcon.vue'
import UiInput from '../components/ui/UiInput.vue'
import UiMenu from '../components/ui/UiMenu.vue'
import UiTopBar from '../components/ui/UiTopBar.vue'
import type { VideoRatio } from '../../storage/types'
import { formatDuration, formatRatio, mediaLabel } from '../format'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import { downloadAsset } from '../download'
import { assetTrashMessage } from '../services/asset-usage'
import { createCharacterFromAsset } from '../services/characters'
import { useTasks } from '../stores/tasks'
import { useWorkspace } from '../stores/workspace'

const route = useRoute()
const router = useRouter()
const ws = useWorkspace()
const tasks = useTasks()
const pid = computed(() => String(route.params.pid))
const gid = computed(() => String(route.params.gid))
const project = computed(() => ws.repos!.getProject(pid.value))
const gen = computed(() => (tasks.version, ws.repos!.getGeneration(gid.value)))
const asset = computed(() => (gen.value?.assetId ? ws.repos!.getAsset(gen.value.assetId) : null))
const ingredients = computed(() => ws.repos!.listIngredients(gid.value).map(i => {
  const r = ws.repos!
  if (i.type === 'character') {
    const c = r.getCharacter(i.refId)
    return { ...i, label: c?.name ?? '(supprimé)', assetId: c?.portraitAssetId ?? c?.bodyAssetId }
  }
  const a = r.getAsset(i.refId)
  return { ...i, label: a?.path.split('/').pop() ?? '(supprimé)', assetId: a?.id }
}))
const duration = computed(() => gen.value?.type === 'video' ? formatDuration(asset.value?.duration) : null)
const mediaRatio = computed(() => formatRatio(asset.value, gen.value?.settings.ratio))
const wrongFormat = computed(() => !!(asset.value?.width && asset.value?.height && gen.value &&
  ratioBadge(gen.value.settings.ratio, { width: asset.value.width, height: asset.value.height }) === 'format-different'))

const error = ref<string | null>(null)
const busy = ref(false)
const promoting = ref(false)
const addingToMontage = ref(false)
const promoName = ref('')
const deleting = ref(false)
const promptOpen = ref(false)
const longPrompt = computed(() => (gen.value?.prompt.length ?? 0) > 220 || (gen.value?.prompt.split('\n').length ?? 0) > 4)
const usages = computed(() => asset.value ? ws.repos!.assetUsages(asset.value.id).filter(u => !(u.kind === 'generation' && u.id === gid.value)) : [])
const deleteMessage = computed(() => assetTrashMessage(usages.value, 'Déplacer cette génération dans la corbeille ?'))

async function guard(fn: () => Promise<void> | void) {
  if (busy.value) return
  busy.value = true
  error.value = null
  try { await fn() } catch (e) { error.value = (e as Error).message } finally { busy.value = false }
}
const rerun = () => guard(async () => { const id = await tasks.retry(gid.value); await router.push(`/p/${pid.value}/generation/${id}`) })
const download = () => guard(() => downloadAsset(ws.repos!, asset.value!.id))
function promote() {
  void guard(() => {
    const name = promoName.value.trim()
    if (!name) throw new Error('Donnez un nom.')
    const c = createCharacterFromAsset(ws.repos!, pid.value, name, asset.value!.id)
    void router.push(`/p/${pid.value}/character/${c.id}`)
    promoting.value = false
  })
}
watch(gid, () => { promoting.value = false; addingToMontage.value = false })
function openMontage(id: string) {
  addingToMontage.value = false
  void router.push(`/p/${pid.value}/montage/${id}`)
}
async function remove() {
  await guard(async () => {
    if (asset.value) await ws.repos!.trashAsset(asset.value.id)
    await ws.repos!.trash('generation', gid.value)
    deleting.value = false
    await router.push(`/p/${pid.value}/generations`)
  })
}
</script>

<template>
  <AppShell :project-id="pid" :name="project?.name ?? ''" section="generations" detail>
    <main class="detail-screen">
      <UiTopBar :back-to="`/p/${pid}/generations`" back-label="Retour aux générations">
        <template #title>{{ gen ? (gen.prompt || mediaLabel(gen.type)) : 'Génération' }}</template>
        <template v-if="gen">
          <UiButton v-if="asset" data-test="download" variant="icon" aria-label="Télécharger" title="Télécharger" :disabled="busy" @click="download"><UiIcon name="download" /></UiButton>
          <UiMenu label="Plus d’actions" icon="more">
            <button v-if="asset && asset.type === 'image'" type="button" role="menuitem" data-test="promote-character" @click="promoting = true; promoName = ''">Promouvoir en personnage</button>
            <button v-if="asset && asset.type === 'video'" type="button" role="menuitem" data-test="add-to-montage" @click="addingToMontage = true">Ajouter à un montage</button>
            <button type="button" role="menuitem" class="danger" data-test="delete" :disabled="busy" @click="deleting = true">Supprimer</button>
          </UiMenu>
          <UiButton data-test="rerun" variant="primary" :disabled="busy" @click="rerun"><UiIcon name="retry" /> Relancer</UiButton>
        </template>
      </UiTopBar>

      <div v-if="gen" class="detail-columns">
        <section class="stage" aria-label="Visionneuse">
          <MediaCard :asset="asset" :type="gen.type" :ratio="gen.settings.ratio" :status="gen.status" :label="gen.prompt || mediaLabel(gen.type)" mode="viewer" />
        </section>

        <section class="detail-panel">
          <div class="row flex-wrap">
            <UiBadge :tone="gen.status === 'terminée' ? 'success' : gen.status === 'échec' ? 'danger' : 'neutral'">{{ gen.status.replace('_', ' ') }}</UiBadge>
            <UiBadge v-if="wrongFormat" tone="warning">format différent</UiBadge>
          </div>
          <p v-if="gen.error" class="detail-error" role="alert">{{ gen.error }}</p>
          <ul v-if="ingredients.length" class="ingredient-list" aria-label="Ingrédients">
            <li v-for="i in ingredients" :key="i.type + i.refId" :title="i.label">
              <MediaCard :asset-id="i.assetId" mode="chip" :label="i.label" />
              <span class="sr-only">{{ i.label }}</span>
            </li>
          </ul>
          <div>
            <h2>Prompt</h2>
            <p class="prompt" :class="{ clamp: longPrompt && !promptOpen }">{{ gen.prompt || '—' }}</p>
            <button v-if="longPrompt" type="button" class="more" @click="promptOpen = !promptOpen">{{ promptOpen ? 'Voir moins' : 'Voir plus' }}</button>
          </div>
          <details><summary class="muted">Prompt final envoyé</summary><p class="final-text">{{ gen.finalPrompt }}</p></details>
          <dl class="media-facts">
            <div><dt>Type</dt><dd>{{ mediaLabel(gen.type) }}</dd></div>
            <div v-if="mediaRatio"><dt>Ratio</dt><dd>{{ mediaRatio }}</dd></div>
            <div v-if="duration"><dt>Durée</dt><dd>{{ duration }}</dd></div>
            <div v-if="asset?.width && asset.height"><dt>Résolution</dt><dd>{{ asset.width }} × {{ asset.height }}</dd></div>
          </dl>
          <div v-if="promoting" class="row flex-wrap">
            <UiInput v-model="promoName" data-test="promote-name" placeholder="Nom du personnage" aria-label="Nom" @keydown.enter="promote" />
            <UiButton data-test="promote-ok" variant="primary" :disabled="busy" @click="promote">Créer</UiButton>
            <UiButton @click="promoting = false">Annuler</UiButton>
          </div>
          <p v-if="error" data-test="error" class="detail-error" role="alert">{{ error }}</p>
        </section>
      </div>
      <p v-else class="muted detail-page">Génération introuvable.</p>
      <AddToMontageDialog v-if="addingToMontage && asset && gen" :asset="asset" :ratio="(gen.settings.ratio as VideoRatio)" @close="addingToMontage = false" @added="openMontage" />
      <ConfirmDialog v-if="deleting" :message="deleteMessage" confirm-label="Déplacer en corbeille" @confirm="remove" @cancel="deleting = false" />
    </main>
  </AppShell>
</template>

<style scoped>
.detail-screen { flex: 1; min-width: 0; }
.detail-columns { padding: 0 clamp(.85rem, 2.6vw, 2rem) 2rem; }
.stage { min-width: 0; display: grid; align-items: center; }
.stage :deep(.media-card) { height: auto; }
.prompt { margin: 0; white-space: pre-wrap; line-height: 1.5; }
.prompt.clamp { display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
.more { padding: .2rem 0; background: transparent; color: var(--color-subtle); }
.more:hover:not(:disabled) { background: transparent; color: var(--color-ink); }
.media-facts { display: flex; flex-wrap: wrap; gap: .5rem 1.25rem; margin: 0; font-size: .75rem; font-variant-numeric: tabular-nums; color: var(--color-subtle); }
.media-facts > div { display: flex; gap: .35rem; }
.media-facts dt::after { content: ' :'; }
.media-facts dd { margin: 0; color: var(--color-ink); }
.final-text { margin-top: .5rem; padding: .75rem; border-radius: var(--radius-control); background: var(--color-surface); color: var(--color-subtle); white-space: pre-wrap; }
.ingredient-list { display: flex; flex-wrap: wrap; gap: .5rem; margin: 0; padding: 0; list-style: none; }
.ingredient-list li { width: 56px; height: 56px; }
.ingredient-list :deep(.media-card), .ingredient-list :deep(.media-frame), .ingredient-list :deep(.thumb) { height: 100%; border-radius: 12px; }
.danger { color: var(--color-critical); }
</style>
