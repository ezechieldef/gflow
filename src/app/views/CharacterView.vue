<script setup lang="ts">
import { IMAGE_RATIOS } from '../format'
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import AppShell from '../components/AppShell.vue'
import MediaCard from '../components/MediaCard.vue'
import UiBadge from '../components/ui/UiBadge.vue'
import UiButton from '../components/ui/UiButton.vue'
import UiIcon from '../components/ui/UiIcon.vue'
import UiInput from '../components/ui/UiInput.vue'
import UiTopBar from '../components/ui/UiTopBar.vue'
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
  <AppShell :project-id="pid" :name="project?.name ?? ''" section="characters" detail>
    <main class="detail-screen">
      <UiTopBar :back-to="`/p/${pid}/characters`" back-label="Retour aux personnages">
        <template #title>{{ character?.name ?? 'Personnage' }}</template>
        <UiButton v-if="character" data-test="favorite" variant="icon" :aria-pressed="!!character.favorite" :aria-label="character.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'" :title="character.favorite ? 'Favori' : 'Ajouter aux favoris'" @click="toggleFavorite">
          <UiIcon name="star" :class="{ filled: character.favorite }" />
        </UiButton>
      </UiTopBar>
      <div v-if="character" class="detail-columns">
        <section class="character-stage" aria-label="Images du personnage">
          <div class="kind-switch" role="group" aria-label="Image du personnage">
            <button type="button" data-test="kind-portrait" :aria-pressed="kind === 'portrait'" @click="kind = 'portrait'">Portrait</button>
            <button type="button" data-test="kind-body" :aria-pressed="kind === 'body'" @click="kind = 'body'">Corps</button>
          </div>
          <MediaCard :asset-id="currentAssetId" :label="character.name" placeholder="person" mode="viewer" />
          <div v-if="versions.length" class="versions">
            <button v-for="(v, index) in versions" :key="v.id" type="button" data-test="version" class="version" :aria-pressed="v.assetId === currentAssetId" :aria-label="`Version ${index + 1}`" @click="revert(v.id)">
              <MediaCard :asset-id="v.assetId" mode="chip" />
            </button>
          </div>
          <div class="mini-composer glass">
            <textarea v-model="modify" data-test="modify" rows="1" aria-label="Modifier l’image" placeholder="Modifier l’image…" />
            <select v-model="ratio" class="ratio" aria-label="Ratio"><option v-for="r in IMAGE_RATIOS" :key="r" :value="r">{{ r }}</option></select>
            <UiButton data-test="modify-go" variant="primary" class="go" aria-label="Générer" title="Générer" :disabled="!modify.trim()" @click="go"><UiIcon name="arrowUp" /></UiButton>
          </div>
          <p v-if="error" data-test="error" class="detail-error" role="alert">{{ error }}</p>
        </section>

        <section class="detail-panel">
          <input v-model="name" class="title-input" data-test="name" aria-label="Nom" @blur="name.trim() ? save({ name: name.trim() }) : name = character.name" />
          <label class="detail-field">Voix<textarea v-model="voice" data-test="voice" placeholder="Décrivez la voix…" @blur="save({ voice })" /></label>
          <label class="detail-field">Infos<textarea v-model="infos" data-test="infos" placeholder="Âge, apparence, tenue…" @blur="save({ infos })" /></label>
          <section class="history">
            <h3>Historique des prompts</h3>
            <p v-if="!history.length" class="muted">Aucun prompt pour l’instant.</p>
            <article v-for="g in history" :key="g.id" class="history-entry">
              <UiBadge>{{ g.targetKind === 'body' ? 'corps' : 'portrait' }} · {{ g.status }}</UiBadge>
              <p>{{ g.prompt }}</p>
              <div class="entry-actions">
                <UiButton :data-test="`rerun-${g.id}`" @click="rerun(g.id)">Relancer</UiButton>
                <UiButton :data-test="`reuse-${g.id}`" @click="modify = g.prompt">Réutiliser</UiButton>
              </div>
            </article>
          </section>
        </section>
      </div>
      <p v-else class="muted detail-page">Personnage introuvable.</p>
    </main>
  </AppShell>
</template>

<style scoped>
.detail-screen { flex: 1; min-width: 0; }
.detail-columns { padding: 0 clamp(.85rem, 2.6vw, 2rem) 2rem; }
.character-stage { display: grid; gap: .8rem; justify-items: center; min-width: 0; }
.character-stage > :deep(.media-card) { width: min(100%, 34rem); height: auto; }
.kind-switch { display: inline-flex; gap: 2px; padding: 3px; border-radius: 9999px; background: var(--color-surface); }
.kind-switch button { min-height: 32px; padding: .2rem .9rem; border-radius: 9999px; background: transparent; color: var(--color-subtle); }
.kind-switch button[aria-pressed="true"] { background: var(--color-overlay); color: #fff; }
.versions { display: flex; flex-wrap: wrap; justify-content: center; gap: .5rem; }
.version { width: 56px; padding: 0; background: transparent; border-radius: 12px; overflow: hidden; }
.version[aria-pressed="true"] { outline: 2px solid #fff; }
.mini-composer { display: flex; align-items: center; gap: .5rem; width: min(100%, 34rem); padding: .4rem .5rem .4rem 1rem; border-radius: var(--radius-composer); }
.mini-composer textarea { flex: 1; min-height: 2.4rem; resize: none; background: transparent; padding: .5rem 0; outline: none; }
.mini-composer .ratio { width: auto; background: transparent; color: var(--color-subtle); }
.go { width: 40px; min-height: 40px; padding: 0; border-radius: 50%; }
.title-input { background: transparent; padding: .3rem 0; font-size: 1.75rem; font-weight: 500; }
.title-input:hover:not(:disabled), .title-input:focus { background: var(--color-surface); padding-inline: .6rem; }
.detail-field :is(textarea) { background: transparent; padding-inline: 0; }
.detail-field :is(textarea):focus, .detail-field :is(textarea):hover { background: var(--color-surface); padding-inline: .7rem; }
.filled { fill: currentColor; }
.history { display: grid; gap: .3rem; }
.history-entry { display: grid; gap: .4rem; padding: .7rem 0; }
.history-entry p { margin: 0; }
.entry-actions { display: flex; gap: .4rem; opacity: 0; transition: opacity 150ms ease; }
.history-entry:hover .entry-actions, .history-entry:focus-within .entry-actions { opacity: 1; }
</style>
