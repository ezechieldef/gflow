<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ratioBadge } from '../../media/probe'
import AddToMontageDialog from '../components/AddToMontageDialog.vue'
import AppShell from '../components/AppShell.vue'
import MediaCard from '../components/MediaCard.vue'
import UiBadge from '../components/ui/UiBadge.vue'
import UiButton from '../components/ui/UiButton.vue'
import UiInput from '../components/ui/UiInput.vue'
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
  <AppShell :project-id="pid" :name="project?.name ?? ''" section="generations">
    <main class="detail-page">
      <router-link :to="`/p/${pid}/generations`" class="detail-back">← Générations</router-link>

      <div v-if="gen" class="detail-columns">
        <section class="detail-preview" aria-label="Visionneuse">
          <MediaCard :asset="asset" :type="gen.type" :ratio="gen.settings.ratio" :status="gen.status" :label="gen.prompt || mediaLabel(gen.type)" mode="viewer" />
          <dl class="media-facts">
            <div><dt>Type</dt><dd>{{ mediaLabel(gen.type) }}</dd></div>
            <div v-if="mediaRatio"><dt>Ratio</dt><dd>{{ mediaRatio }}</dd></div>
            <div v-if="duration"><dt>Durée</dt><dd>{{ duration }}</dd></div>
            <div v-if="asset?.width && asset.height"><dt>Résolution</dt><dd>{{ asset.width }} × {{ asset.height }}</dd></div>
          </dl>
        </section>

        <section class="detail-panel">
          <div class="row flex-wrap">
            <UiBadge :tone="gen.status === 'terminée' ? 'success' : gen.status === 'échec' ? 'danger' : 'neutral'">{{ gen.status.replace('_', ' ') }}</UiBadge>
            <UiBadge v-if="wrongFormat" tone="warning">format différent</UiBadge>
          </div>
          <p v-if="gen.error" class="detail-error" role="alert">{{ gen.error }}</p>
          <div><h2>Prompt</h2><p class="whitespace-pre-wrap">{{ gen.prompt || '—' }}</p></div>
          <details><summary class="muted">Prompt final envoyé</summary><p class="final-text">{{ gen.finalPrompt }}</p></details>
          <div v-if="ingredients.length">
            <h3>Ingrédients</h3>
            <ul class="ingredient-list">
              <li v-for="i in ingredients" :key="i.type + i.refId" class="row">
                <MediaCard :asset-id="i.assetId" mode="chip" />
                <span>{{ i.label }}</span>
              </li>
            </ul>
          </div>

          <div class="row flex-wrap">
            <UiButton data-test="rerun" variant="primary" :disabled="busy" @click="rerun">Relancer</UiButton>
            <template v-if="asset">
              <UiButton data-test="download" :disabled="busy" @click="download">Télécharger</UiButton>
              <UiButton v-if="asset.type === 'image'" data-test="promote-character" @click="promoting = true; promoName = ''">Promouvoir en personnage</UiButton>
              <UiButton v-if="asset.type === 'video'" data-test="add-to-montage" @click="addingToMontage = true">Ajouter à un montage</UiButton>
            </template>
            <UiButton data-test="delete" variant="danger" :disabled="busy" @click="deleting = true">Supprimer</UiButton>
          </div>
          <div v-if="promoting" class="row flex-wrap">
            <UiInput v-model="promoName" data-test="promote-name" placeholder="Nom du personnage" aria-label="Nom" @keydown.enter="promote" />
            <UiButton data-test="promote-ok" variant="primary" :disabled="busy" @click="promote">Créer</UiButton>
            <UiButton @click="promoting = false">Annuler</UiButton>
          </div>
          <p v-if="error" data-test="error" class="detail-error" role="alert">{{ error }}</p>
        </section>
      </div>
      <p v-else class="muted">Génération introuvable.</p>
      <AddToMontageDialog v-if="addingToMontage && asset && gen" :asset="asset" :ratio="gen.settings.ratio" @close="addingToMontage = false" @added="openMontage" />
      <ConfirmDialog v-if="deleting" :message="deleteMessage" confirm-label="Déplacer en corbeille" @confirm="remove" @cancel="deleting = false" />
    </main>
  </AppShell>
</template>

<style scoped>
.media-facts { display: flex; flex-wrap: wrap; gap: .8rem 1.5rem; margin: .75rem .25rem 0; font-size: .8125rem; font-variant-numeric: tabular-nums; }
.media-facts dt { color: var(--color-subtle); }
.media-facts dd { margin: .15rem 0 0; font-weight: 600; }
.final-text { margin-top: .5rem; padding: .65rem; border: 1px solid var(--color-outline); border-radius: var(--radius-control); background: var(--color-canvas); color: var(--color-subtle); white-space: pre-wrap; }
.ingredient-list { display: flex; flex-wrap: wrap; gap: .4rem; }
.ingredient-list li { padding: .25rem .55rem .25rem .25rem; border-radius: 999px; border: 1px solid var(--color-outline); font-size: .8125rem; }
.ingredient-list :deep(.media-card) { width: 26px; flex: none; }
</style>
