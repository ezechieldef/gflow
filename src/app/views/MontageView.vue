<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { Asset, MontageClip, Ratio } from '../../storage/types'
import AppShell from '../components/AppShell.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import MontagePlayer from '../components/MontagePlayer.vue'
import MontageTimeline from '../components/MontageTimeline.vue'
import MediaCard from '../components/MediaCard.vue'
import UiButton from '../components/ui/UiButton.vue'
import UiDialog from '../components/ui/UiDialog.vue'
import UiIcon from '../components/ui/UiIcon.vue'
import UiSegmented from '../components/ui/UiSegmented.vue'
import { downloadAsset } from '../download'
import { formatDuration } from '../format'
import { ensureVideoDuration } from '../services/video-duration'
import { clipDuration, formatTimelineTime } from '../services/timeline'
import { useTasks } from '../stores/tasks'
import { useWorkspace } from '../stores/workspace'

const route = useRoute()
const router = useRouter()
const repo = useWorkspace().repos!
const tasks = useTasks()
const pid = computed(() => String(route.params.pid))
const id = computed(() => String(route.params.mid))
const project = computed(() => repo.getProject(pid.value))
const revision = ref(0)
const montage = computed(() => {
  void revision.value
  const item = repo.editing.getMontage(id.value)
  return item?.projectId === pid.value ? item : null
})
const clips = computed(() => (revision.value, montage.value ? repo.editing.listClips(id.value) : []))
const videos = computed(() => (revision.value, tasks.version, repo.listAssets(pid.value).filter(asset => asset.type === 'video')))
const assets = computed(() => new Map(videos.value.map(asset => [asset.id, asset])))
const selected = ref<string | null>(null)
const active = computed(() => clips.value.find(clip => clip.id === selected.value))
const activeAsset = computed(() => active.value ? assets.value.get(active.value.assetId) : undefined)
const error = ref('')
const adding = ref(false)
const loadingVideo = ref(false)
const query = ref('')
const filteredVideos = computed(() => videos.value.filter(asset => asset.path.split('/').pop()?.toLowerCase().includes(query.value.trim().toLowerCase())))
const deleting = ref(false)
const position = ref(0)
const player = useTemplateRef('player')
const exporting = ref(false)
const progress = ref(0)
const exported = ref<Asset | null>(null)
const cancelled = ref(false)
const skipped = ref<string[]>([])
let controller: AbortController | undefined
const ratios = [['16:9', '16:9'], ['9:16', '9:16']] as const
const ratio = computed<Ratio>({ get: () => montage.value?.ratio ?? '16:9', set: value => updateMontage(montage.value!.name, value) })

watch(id, () => {
  controller?.abort()
  error.value = ''
  addedReset()
  selected.value = null
  position.value = 0
  exported.value = null
  cancelled.value = false
  deleting.value = false
  const entries = window.history.state?.storyboardSkipped
  skipped.value = Array.isArray(entries) ? entries.filter(entry => typeof entry === 'string') : []
}, { immediate: true })
watch(clips, items => {
  if (!items.some(clip => clip.id === selected.value)) selected.value = items[0]?.id ?? null
}, { immediate: true })
onBeforeUnmount(() => controller?.abort())

function apply(action: () => unknown) {
  error.value = ''
  try { action(); revision.value++ }
  catch (e) { error.value = (e as Error).message }
}
function updateMontage(name: string, format: Ratio) {
  apply(() => repo.editing.updateMontage(id.value, name, format))
}
function addedReset() {
  adding.value = false
  query.value = ''
}
async function addClip(asset: Asset) {
  if (loadingVideo.value) return
  loadingVideo.value = true
  const montageId = id.value
  error.value = ''
  try {
    await ensureVideoDuration(repo, asset.id)
    if (montageId === id.value) apply(() => { selected.value = repo.editing.addClip(montageId, asset.id); addedReset() })
  } catch (e) { error.value = (e as Error).message }
  finally { loadingVideo.value = false }
}
function changeClip(clip: MontageClip, patch: Partial<Pick<MontageClip, 'trimStart' | 'trimEnd' | 'speed'>>) {
  apply(() => {
    const { trimStart, trimEnd, speed } = { ...clip, ...patch }
    repo.editing.updateClip(id.value, clip.id, trimStart, trimEnd, speed)
  })
}
function numericField(event: Event, clip: MontageClip, field: 'trimStart' | 'trimEnd' | 'speed') {
  const input = event.currentTarget as HTMLInputElement
  changeClip(clip, { [field]: input.valueAsNumber })
  if (error.value) input.value = String(clip[field])
}
function trimClip(clipId: string, start: number, end: number) {
  const clip = clips.value.find(item => item.id === clipId)
  if (clip) changeClip(clip, { trimStart: start, trimEnd: end })
}
function selectClip(clipId: string, seek = false) {
  selected.value = clipId
  if (seek) {
    let start = 0
    for (const clip of clips.value) {
      if (clip.id === clipId) break
      start += clipDuration(clip)
    }
    player.value?.seek(start)
  }
}
async function startExport() {
  if (exporting.value || !montage.value || !clips.value.length) return
  const source = montage.value
  const sourceClips = clips.value
  player.value?.stop()
  exported.value = null
  error.value = ''
  cancelled.value = false
  progress.value = 0
  exporting.value = true
  const task = new AbortController()
  controller = task
  try {
    const { exportMontage } = await import('../services/export-montage')
    const asset = await exportMontage(repo, source, sourceClips, task.signal, fraction => { progress.value = fraction })
    if (source.id === id.value) { exported.value = asset; revision.value++ }
  } catch (e) {
    if (source.id === id.value) {
      if (task.signal.aborted) cancelled.value = true
      else error.value = (e as Error).message
    }
  } finally { exporting.value = false; controller = undefined }
}
async function removeMontage() {
  try {
    await repo.trash('montage', id.value)
    await router.push(`/p/${pid.value}/montages`)
  } catch (e) { error.value = (e as Error).message }
  finally { deleting.value = false }
}
async function downloadExport() {
  if (!exported.value) return
  try { await downloadAsset(repo, exported.value.id) }
  catch (e) { error.value = (e as Error).message }
}
</script>

<template>
  <AppShell :project-id="pid" :name="project?.name ?? ''" section="montages">
    <main class="detail-page">
      <RouterLink :to="`/p/${pid}/montages`" class="detail-back">← Montages</RouterLink>
      <template v-if="montage">
        <header class="editor-header">
          <div class="montage-identity">
            <h2>Montage</h2>
            <label class="detail-field">Nom <input :value="montage.name" @change="updateMontage(($event.target as HTMLInputElement).value, ratio)" /></label>
            <UiSegmented v-model="ratio" :options="ratios" label="Format du montage" />
          </div>
          <div class="row flex-wrap">
            <UiButton variant="danger" :disabled="exporting" @click="deleting = true">Supprimer le montage</UiButton>
            <UiButton variant="primary" :disabled="exporting || !clips.length" @click="startExport">Exporter</UiButton>
          </div>
        </header>
        <div v-if="skipped.length" class="export-message" role="status">
          <p>Étapes ignorées lors de la création du montage</p>
          <ul><li v-for="step in skipped" :key="step">{{ step }}</li></ul>
        </div>
        <p v-if="error" class="detail-error export-message" role="alert">{{ error }}</p>
        <div v-if="exporting" class="row flex-wrap export-message">
          <label class="row">Export MP4 <progress :value="progress" max="1" /> {{ Math.round(progress * 100) }} %</label>
          <UiButton @click="controller?.abort()">Annuler l’export</UiButton>
        </div>
        <p v-if="cancelled" class="export-message muted" role="status">Export annulé.</p>
        <div v-if="exported" class="row flex-wrap export-message" role="status">
          <span>Export enregistré dans {{ exported.path.split('/').slice(-2).join('/') }}</span>
          <UiButton @click="downloadExport">Télécharger</UiButton>
        </div>

        <div class="detail-columns montage-columns">
          <div class="detail-preview">
            <MontagePlayer ref="player" :clips="clips" :ratio="ratio" @time="position = $event" />
          </div>
          <section class="detail-panel" aria-label="Clip sélectionné">
            <template v-if="active">
              <h3>Clip {{ active.position }}</h3>
              <p v-if="!activeAsset" class="detail-error">La vidéo source est introuvable.</p>
              <div class="clip-fields">
                <label class="detail-field">Début (s)
                  <input :value="active.trimStart" :disabled="!activeAsset" type="number" min="0" step="any" @change="numericField($event, active, 'trimStart')" />
                </label>
                <label class="detail-field">Fin (s)
                  <input :value="active.trimEnd" :disabled="!activeAsset" type="number" :max="activeAsset?.duration ?? undefined" min="0" step="any" @change="numericField($event, active, 'trimEnd')" />
                </label>
              </div>
              <label class="detail-field">Vitesse
                <input :value="active.speed" :disabled="!activeAsset" type="range" min=".5" max="3" step=".05" @change="numericField($event, active, 'speed')" />
              </label>
              <div class="row flex-wrap speed-input">
                <label class="detail-field">Vitesse numérique
                  <input :value="active.speed" :disabled="!activeAsset" type="number" min=".5" max="3" step=".05" @change="numericField($event, active, 'speed')" />
                </label>
                <UiButton :disabled="!activeAsset" @click="changeClip(active, { speed: 1 })">×1</UiButton>
              </div>
              <p class="muted">Durée effective {{ formatTimelineTime(clipDuration(active)) }}</p>
              <div class="row flex-wrap">
                <UiButton :disabled="active.position === 1" @click="apply(() => repo.editing.moveClip(id, active!.id, clips[active!.position - 2].id))">Vers la gauche</UiButton>
                <UiButton :disabled="active.position === clips.length" @click="apply(() => repo.editing.moveClip(id, active!.id, clips[active!.position].id))">Vers la droite</UiButton>
                <UiButton @click="apply(() => { selected = repo.editing.duplicateClip(id, active!.id) })">Dupliquer</UiButton>
                <UiButton variant="danger" @click="apply(() => repo.editing.removeClip(id, active!.id))">Retirer</UiButton>
              </div>
            </template>
            <p v-else class="muted">Sélectionnez un clip pour régler le rognage et la vitesse.</p>
          </section>
        </div>

        <section class="detail-panel timeline-panel">
          <div class="row justify-between flex-wrap">
            <h3>Timeline</h3>
            <UiButton @click="adding = true"><UiIcon name="plus" /> Ajouter</UiButton>
          </div>
          <MontageTimeline :clips="clips" :assets="assets" :selected="selected" :position="position"
            @select="selectClip($event, !exporting)" @seek="player?.seek($event)"
            @move="(from, to) => apply(() => repo.editing.moveClip(id, from, to))" @trim="trimClip" />
        </section>
        <UiDialog v-if="adding" title="Ajouter une vidéo" @close="addedReset">
          <input v-model="query" aria-label="Rechercher une vidéo" placeholder="Rechercher…" autofocus />
          <div v-if="filteredVideos.length" class="video-picker">
            <button v-for="asset in filteredVideos" :key="asset.id" type="button" :disabled="loadingVideo" @click="addClip(asset)">
              <MediaCard :asset="asset" :label="asset.path.split('/').pop()" mode="compact" />
              <span class="muted">{{ formatDuration(asset.duration) ?? 'Durée inconnue' }}</span>
            </button>
          </div>
          <p v-else class="muted">Aucune vidéo à afficher.</p>
          <p v-if="error" class="detail-error" role="alert">{{ error }}</p>
        </UiDialog>
        <ConfirmDialog v-if="deleting" message="Déplacer ce montage dans la corbeille ?" confirm-label="Supprimer" @cancel="deleting = false" @confirm="removeMontage" />
      </template>
      <p v-else class="muted">Montage introuvable.</p>
    </main>
  </AppShell>
</template>

<style scoped>
.editor-header { display: flex; align-items: end; justify-content: space-between; flex-wrap: wrap; gap: 1rem; border-bottom: 1px solid var(--color-outline); padding-bottom: 1rem; }
.montage-identity { display: grid; gap: .45rem; min-width: min(100%, 18rem); justify-items: start; }
.montage-identity label { width: 100%; }
.montage-columns, .timeline-panel { margin-top: 1rem; }
.clip-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .6rem; }
.speed-input { align-items: end; }
.export-message { margin-block: .65rem; overflow-wrap: anywhere; }
.export-message ul { list-style: disc; padding-inline-start: 1.3rem; color: var(--color-warning); }
.video-picker { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: .5rem; max-height: 50dvh; overflow: auto; }
.video-picker button { min-width: 0; padding: .3rem; text-align: start; font-size: .75rem; }
video, progress, input[type="range"] { accent-color: var(--color-violet); }
</style>
