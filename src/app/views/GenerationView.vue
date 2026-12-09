<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ratioBadge } from '../../media/probe'
import AssetThumb from '../components/AssetThumb.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import { downloadAsset } from '../download'
import { createCharacterFromAsset } from '../services/characters'
import { useTasks } from '../stores/tasks'
import { useWorkspace } from '../stores/workspace'

const route = useRoute()
const router = useRouter()
const ws = useWorkspace()
const tasks = useTasks()
const pid = computed(() => String(route.params.pid))
const gid = computed(() => String(route.params.gid))
const tick = ref(0)
const gen = computed(() => (tick.value, ws.repos!.getGeneration(gid.value)))
const asset = computed(() => (gen.value?.assetId ? ws.repos!.getAsset(gen.value.assetId) : null))
const ingredients = computed(() => ws.repos!.listIngredients(gid.value).map(i => {
  const r = ws.repos!
  const label = i.type === 'character' ? r.getCharacter(i.refId)?.name : i.type === 'scene' ? r.getScene(i.refId)?.name : r.getAsset(i.refId)?.path.split('/').pop()
  return { ...i, label: label ?? '(supprimé)' }
}))
const wrongFormat = computed(() => !!(asset.value?.width && asset.value?.height && gen.value &&
  ratioBadge(gen.value.settings.ratio, { width: asset.value.width, height: asset.value.height }) === 'format-different'))

const error = ref<string | null>(null)
const promoting = ref<'character' | 'scene' | null>(null)
const promoName = ref('')
const deleting = ref(false)
const usages = computed(() => asset.value ? ws.repos!.assetUsages(asset.value.id).filter(u => !(u.kind === 'generation' && u.id === gid.value)) : [])
const deleteMessage = computed(() => usages.value.length
  ? `Ce fichier est encore utilisé par :\n${usages.value.map(u => `• ${u.kind === 'character' ? 'Personnage' : u.kind === 'scene' ? 'Scène' : 'Génération'} « ${u.name} »`).join('\n')}\n\nLe déplacer quand même dans la corbeille ?`
  : 'Déplacer cette génération dans la corbeille ?')

async function guard(fn: () => Promise<void> | void) {
  error.value = null
  try { await fn() } catch (e) { error.value = (e as Error).message }
}
const rerun = () => guard(async () => { const id = await tasks.retry(gid.value); await router.push(`/p/${pid.value}/generation/${id}`) })
const download = () => guard(() => downloadAsset(ws.repos!, asset.value!.id))
function promote() {
  void guard(() => {
    const name = promoName.value.trim()
    if (!name) throw new Error('Donnez un nom.')
    if (promoting.value === 'character') {
      const c = createCharacterFromAsset(ws.repos!, pid.value, name, asset.value!.id)
      void router.push(`/p/${pid.value}/character/${c.id}`)
    } else {
      const s = ws.repos!.createScene(pid.value, { name, description: '', assetId: asset.value!.id })
      void router.push(`/p/${pid.value}/scene/${s.id}`)
    }
    promoting.value = null
  })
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
  <div v-if="gen" class="page">
    <router-link :to="`/p/${pid}/generations`" class="muted">← Générations</router-link>
    <div class="card" style="display: grid; gap: .8rem; margin-top: 1rem">
      <div class="row">
        <span class="badge" :class="{ ok: gen.status === 'terminée', err: gen.status === 'échec' }">{{ gen.status }}</span>
        <span class="badge">{{ gen.type === 'video' ? 'Vidéo' : 'Image' }} {{ gen.settings.ratio }}</span>
        <span v-if="wrongFormat" class="badge warn">format différent</span>
      </div>
      <div style="max-width: 480px"><AssetThumb :asset-id="gen.assetId" :type="gen.type" /></div>
      <p v-if="gen.error" class="badge err" style="white-space: normal">{{ gen.error }}</p>
      <div><strong>Prompt</strong><p>{{ gen.prompt || '—' }}</p></div>
      <details><summary class="muted">Prompt final envoyé</summary><pre style="white-space: pre-wrap">{{ gen.finalPrompt }}</pre></details>
      <div v-if="ingredients.length"><strong>Ingrédients</strong>
        <div class="row" style="flex-wrap: wrap"><span v-for="i in ingredients" :key="i.type + i.refId" class="badge">{{ i.label }}</span></div>
      </div>
      <div class="row" style="flex-wrap: wrap">
        <button data-test="rerun" class="primary" @click="rerun">Relancer</button>
        <template v-if="asset">
          <button data-test="download" @click="download">Télécharger</button>
          <button data-test="promote-character" @click="promoting = 'character'; promoName = ''">Promouvoir en personnage</button>
          <button data-test="promote-scene" @click="promoting = 'scene'; promoName = ''">Promouvoir en scène</button>
        </template>
        <button data-test="delete" class="danger" @click="deleting = true">Supprimer</button>
      </div>
      <div v-if="promoting" class="row">
        <input v-model="promoName" data-test="promote-name" :placeholder="promoting === 'character' ? 'Nom du personnage' : 'Nom de la scène'" />
        <button data-test="promote-ok" class="primary" @click="promote">Créer</button>
        <button @click="promoting = null">Annuler</button>
      </div>
      <p v-if="error" data-test="error" class="badge err">{{ error }}</p>
    </div>
    <ConfirmDialog v-if="deleting" :message="deleteMessage" confirm-label="Déplacer en corbeille" @confirm="remove" @cancel="deleting = false" />
  </div>
  <div v-else class="page"><p class="muted">Génération introuvable.</p></div>
</template>
