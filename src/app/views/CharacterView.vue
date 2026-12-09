<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import AppShell from '../components/AppShell.vue'
import MediaCard from '../components/MediaCard.vue'
import UiBadge from '../components/ui/UiBadge.vue'
import UiButton from '../components/ui/UiButton.vue'
import UiInput from '../components/ui/UiInput.vue'
import { useTasks } from '../stores/tasks'
import { useWorkspace } from '../stores/workspace'
import type { ImageKind, Ratio } from '../../storage/types'

const route = useRoute()
const ws = useWorkspace()
const tasks = useTasks()
const pid = computed(() => String(route.params.pid))
const project = computed(() => ws.repos!.getProject(pid.value))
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
watch(cid, () => {
  name.value = character.value?.name ?? ''
  voice.value = character.value?.voice ?? ''
  infos.value = character.value?.infos ?? ''
  modify.value = ''
  kind.value = 'portrait'
  error.value = null
})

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
  <AppShell :project-id="pid" :name="project?.name ?? ''" section="characters">
    <main class="detail-page">
      <router-link :to="`/p/${pid}/characters`" class="detail-back">← Personnages</router-link>
      <div v-if="character" class="detail-columns">
        <section class="detail-preview character-preview" aria-label="Images du personnage">
          <div class="row flex-wrap" role="group" aria-label="Image du personnage">
            <UiButton data-test="kind-portrait" :variant="kind === 'portrait' ? 'primary' : 'ghost'" :aria-pressed="kind === 'portrait'" @click="kind = 'portrait'">Portrait</UiButton>
            <UiButton data-test="kind-body" :variant="kind === 'body' ? 'primary' : 'ghost'" :aria-pressed="kind === 'body'" @click="kind = 'body'">Corps</UiButton>
          </div>
          <MediaCard :asset-id="currentAssetId" :label="character.name" placeholder="person" mode="viewer" />
          <div v-if="versions.length" class="row versions">
            <button v-for="(v, index) in versions" :key="v.id" data-test="version" class="version" :aria-pressed="v.assetId === currentAssetId" :aria-label="`Version ${index + 1}`" @click="revert(v.id)">
              <MediaCard :asset-id="v.assetId" mode="chip" />
            </button>
          </div>
          <label class="detail-field">Modifier l’image
            <textarea v-model="modify" data-test="modify" rows="2" placeholder="Que voulez-vous modifier ?" />
          </label>
          <div class="row flex-wrap">
            <select v-model="ratio" class="w-auto" aria-label="Ratio"><option value="9:16">9:16</option><option value="16:9">16:9</option></select>
            <UiButton data-test="modify-go" variant="primary" :disabled="!modify.trim()" @click="go">Générer</UiButton>
          </div>
          <p v-if="error" data-test="error" class="detail-error" role="alert">{{ error }}</p>
        </section>

        <section class="detail-panel">
          <div class="row justify-between flex-wrap">
            <h2 class="m-0">Personnage</h2>
            <UiButton data-test="favorite" variant="ghost" :aria-pressed="!!character.favorite" @click="toggleFavorite">{{ character.favorite ? '★ Favori' : '☆ Favori' }}</UiButton>
          </div>
          <label class="detail-field">Nom
            <UiInput v-model="name" data-test="name" @blur="name.trim() ? save({ name: name.trim() }) : name = character.name" />
          </label>
          <label class="detail-field">Voix<textarea v-model="voice" data-test="voice" placeholder="Décrivez la voix…" @blur="save({ voice })" /></label>
          <label class="detail-field">Infos<textarea v-model="infos" data-test="infos" placeholder="Âge, apparence, tenue…" @blur="save({ infos })" /></label>
          <section class="history">
            <h3>Historique des prompts</h3>
            <p v-if="!history.length" class="muted">Aucun prompt pour l’instant.</p>
            <article v-for="g in history" :key="g.id" class="history-entry">
              <UiBadge>{{ g.targetKind === 'body' ? 'corps' : 'portrait' }} · {{ g.status }}</UiBadge>
              <p>{{ g.prompt }}</p>
              <div class="row flex-wrap">
                <UiButton :data-test="`rerun-${g.id}`" @click="rerun(g.id)">Relancer</UiButton>
                <UiButton :data-test="`reuse-${g.id}`" @click="modify = g.prompt">Réutiliser</UiButton>
              </div>
            </article>
          </section>
        </section>
      </div>
      <p v-else class="muted">Personnage introuvable.</p>
    </main>
  </AppShell>
</template>

<style scoped>
.character-preview { display: grid; gap: .65rem; }
.versions { flex-wrap: wrap; }
.version { width: 56px; padding: 2px; }
.version[aria-pressed="true"] { border-color: var(--color-violet); }
.history, .history-entry { border-top: 1px solid var(--color-outline); padding-top: .7rem; }
.history-entry { margin-top: .6rem; display: grid; gap: .4rem; }
</style>
