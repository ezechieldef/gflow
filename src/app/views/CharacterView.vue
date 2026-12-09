<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import AssetThumb from '../components/AssetThumb.vue'
import { useTasks } from '../stores/tasks'
import { useWorkspace } from '../stores/workspace'
import type { ImageKind, Ratio } from '../../storage/types'

const route = useRoute()
const ws = useWorkspace()
const tasks = useTasks()
const pid = computed(() => String(route.params.pid))
const cid = computed(() => String(route.params.cid))
const tick = ref(0)
const bump = () => tick.value++
watch(() => tasks.version, bump)

const character = computed(() => (tick.value, ws.repos!.getCharacter(cid.value)))
const kind = ref<ImageKind>('portrait')
const versions = computed(() => (tick.value, ws.repos!.listCharacterImages(cid.value, kind.value)))
const history = computed(() => (tick.value, ws.repos!.listPromptHistory(cid.value)))
const currentAssetId = computed(() => kind.value === 'portrait' ? character.value?.portraitAssetId : character.value?.bodyAssetId)

const name = ref(character.value?.name ?? '')
const voice = ref(character.value?.voice ?? '')
const infos = ref(character.value?.infos ?? '')
const modify = ref('')
const ratio = ref<Ratio>('9:16')
const error = ref<string | null>(null)

function save(patch: Parameters<NonNullable<typeof ws.repos>['updateCharacter']>[1]) {
  ws.repos!.updateCharacter(cid.value, patch)
  bump()
}
function toggleFavorite() { save({ favorite: character.value?.favorite ? 0 : 1 }) }
function revert(id: string) { ws.repos!.revertCharacterImage(cid.value, kind.value, id); bump() }

async function go() {
  error.value = null
  try {
    await tasks.submit({
      projectId: pid.value, text: modify.value, kind: 'image', ratio: ratio.value,
      ingredients: currentAssetId.value ? [{ type: 'asset', refId: currentAssetId.value }] : [],
      target: { characterId: cid.value, kind: kind.value },
    })
    modify.value = ''
    bump()
  } catch (e) {
    error.value = (e as Error).message
  }
}
async function rerun(id: string) {
  error.value = null
  try { await tasks.retry(id); bump() } catch (e) { error.value = (e as Error).message }
}
</script>

<template>
  <div v-if="character" class="page wide">
    <router-link :to="`/p/${pid}/characters`" class="muted">← Personnages</router-link>
    <div class="cols">
      <section class="card col">
        <input v-model="name" data-test="name" @blur="name.trim() && save({ name: name.trim() })" />
        <button data-test="favorite" @click="toggleFavorite">{{ character.favorite ? '★ Favori' : '☆ Favori' }}</button>
        <label>Voix<textarea v-model="voice" data-test="voice" placeholder="Décrivez la voix…" @blur="save({ voice })" /></label>
        <label>Infos<textarea v-model="infos" data-test="infos" placeholder="Âge, apparence, tenue…" @blur="save({ infos })" /></label>
      </section>

      <section class="col">
        <div class="row">
          <button data-test="kind-portrait" :class="{ primary: kind === 'portrait' }" @click="kind = 'portrait'">Portrait</button>
          <button data-test="kind-body" :class="{ primary: kind === 'body' }" @click="kind = 'body'">Corps</button>
        </div>
        <div class="big"><AssetThumb :asset-id="currentAssetId" /></div>
        <div class="row versions">
          <button v-for="v in versions" :key="v.id" data-test="version" class="ver" :class="{ cur: v.assetId === currentAssetId }" @click="revert(v.id)">
            <AssetThumb :asset-id="v.assetId" />
          </button>
        </div>
        <textarea v-model="modify" data-test="modify" rows="2" placeholder="Que voulez-vous modifier ?" />
        <div class="row">
          <select v-model="ratio" style="width: auto"><option value="9:16">9:16</option><option value="16:9">16:9</option></select>
          <button data-test="modify-go" class="primary" :disabled="!modify.trim()" @click="go">Générer</button>
        </div>
        <p v-if="error" data-test="error" class="badge err">{{ error }}</p>
      </section>

      <section class="card col">
        <h3>Historique des prompts</h3>
        <p v-if="!history.length" class="muted">Aucun prompt pour l’instant.</p>
        <div v-for="g in history" :key="g.id" class="hist">
          <span class="badge">{{ g.targetKind === 'body' ? 'corps' : 'portrait' }} · {{ g.status }}</span>
          <p>{{ g.prompt }}</p>
          <div class="row">
            <button :data-test="`rerun-${g.id}`" @click="rerun(g.id)">Relancer</button>
            <button :data-test="`reuse-${g.id}`" @click="modify = g.prompt">Réutiliser</button>
          </div>
        </div>
      </section>
    </div>
  </div>
  <div v-else class="page"><p class="muted">Personnage introuvable.</p></div>
</template>

<style scoped>
.wide { max-width: 1200px; }
.cols { display: grid; grid-template-columns: 280px 1fr 300px; gap: 1rem; margin-top: 1rem; }
.col { display: grid; gap: .6rem; align-content: start; }
.big { max-width: 420px; }
.versions { flex-wrap: wrap; }
.ver { width: 64px; padding: 2px; }
.ver.cur { border-color: var(--accent); }
.hist { border-top: 1px solid var(--line); padding-top: .5rem; }
label { display: grid; gap: .25rem; color: var(--muted); }
</style>
