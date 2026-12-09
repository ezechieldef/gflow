<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AssetThumb from '../components/AssetThumb.vue'
import PromptBar from '../components/PromptBar.vue'
import Sidebar from '../components/Sidebar.vue'
import TaskPanel from '../components/TaskPanel.vue'
import NewCharacterDialog from '../components/NewCharacterDialog.vue'
import NewSceneDialog from '../components/NewSceneDialog.vue'
import TrashView from '../components/TrashView.vue'
import { useProject } from '../stores/project'
import { useTasks } from '../stores/tasks'
import type { SubmitInput } from '../services/generation-service'

const route = useRoute()
const pid = computed(() => String(route.params.pid))
const section = computed(() => String(route.params.section ?? 'all'))
const proj = useProject(() => pid.value)
const tasks = useTasks()
const error = ref<string | null>(null)
const notice = ref<string | null>(null)
const dialog = ref<'character' | 'scene' | null>(null)
const router = useRouter()
function created(kind: 'character' | 'scene', id: string) {
  dialog.value = null
  proj.refresh()
  void router.push(`/p/${pid.value}/${kind}/${id}`)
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
  const r = await proj.importFiles([...files])
  notice.value = r.skipped.length ? `Ignoré (type non pris en charge) : ${r.skipped.join(', ')}` : null
}
const show = (s: string) => section.value === 'all' || section.value === s
</script>

<template>
  <div class="layout">
    <Sidebar :project-id="pid" :name="proj.project.value?.name ?? ''" :section="section" />
    <main class="main">
      <div class="content">
        <p v-if="!proj.project.value" class="muted">Projet introuvable.</p>

        <section v-if="show('characters')">
          <div class="row" style="justify-content: space-between"><h2>Personnages</h2><button data-test="new-character" @click="dialog = 'character'">+ Nouveau personnage</button></div>
          <p v-if="!proj.characters.value.length" class="muted">Aucun personnage pour l’instant.</p>
          <div class="grid">
            <router-link v-for="c in proj.characters.value" :key="c.id" :to="`/p/${pid}/character/${c.id}`" class="card tile">
              <AssetThumb :asset-id="c.portraitAssetId" /><strong>{{ c.name }}</strong>
            </router-link>
          </div>
        </section>

        <section v-if="show('scenes')">
          <div class="row" style="justify-content: space-between"><h2>Scènes</h2><button data-test="new-scene" @click="dialog = 'scene'">+ Nouvelle scène</button></div>
          <p v-if="!proj.scenes.value.length" class="muted">Aucune scène pour l’instant.</p>
          <div class="grid">
            <router-link v-for="s in proj.scenes.value" :key="s.id" :to="`/p/${pid}/scene/${s.id}`" class="card tile">
              <AssetThumb :asset-id="s.assetId" /><strong>{{ s.name }}</strong>
            </router-link>
          </div>
        </section>

        <section v-if="show('generations')">
          <h2>Générations</h2>
          <p v-if="!proj.generations.value.length" class="muted">Aucune génération pour l’instant.</p>
          <div class="grid">
            <router-link v-for="g in proj.generations.value" :key="g.id" :to="`/p/${pid}/generation/${g.id}`" class="card tile">
              <AssetThumb :asset-id="g.assetId" :type="g.type" />
              <span class="badge" :class="{ ok: g.status === 'terminée', err: g.status === 'échec' }">{{ g.status }}</span>
              <span class="muted">{{ g.prompt.slice(0, 40) }}</span>
            </router-link>
          </div>
        </section>

        <TrashView v-if="section === 'trash'" :project-id="pid" @changed="proj.refresh()" />

        <section v-if="show('imports')">
          <h2>Importations</h2>
          <div class="card drop" @dragover.prevent @drop.prevent="onFiles($event.dataTransfer?.files ?? null)">
            Glissez des images ou vidéos ici, ou
            <input type="file" multiple accept="image/*,video/*" data-test="import-input" style="width: auto" @change="onFiles(($event.target as HTMLInputElement).files)" />
          </div>
          <p v-if="notice" class="badge warn">{{ notice }}</p>
          <div class="grid" style="margin-top: .8rem">
            <div v-for="a in proj.assets.value.filter(x => x.origin === 'import')" :key="a.id" class="card tile">
              <AssetThumb :asset-id="a.id" :type="a.type" /><span class="muted">{{ a.path.split('/').pop() }}</span>
            </div>
          </div>
        </section>
      </div>

      <NewCharacterDialog v-if="dialog === 'character'" :project-id="pid" @created="created('character', $event)" @close="dialog = null" />
      <NewSceneDialog v-if="dialog === 'scene'" :project-id="pid" @created="created('scene', $event)" @close="dialog = null" />

      <footer class="foot">
        <p v-if="error" data-test="error" class="badge err">{{ error }}</p>
        <TaskPanel :generations="proj.generations.value" />
        <PromptBar :project-id="pid" @submit="onSubmit" />
      </footer>
    </main>
  </div>
</template>

<style scoped>
.layout { display: flex; min-height: 100vh; }
.main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.content { flex: 1; padding: 1.2rem; overflow: auto; display: grid; gap: 1.5rem; align-content: start; }
.tile { display: grid; gap: .4rem; color: var(--text); }
.drop { display: flex; gap: .6rem; align-items: center; border-style: dashed; }
.foot { position: sticky; bottom: 0; padding: .8rem 1.2rem; background: var(--bg); border-top: 1px solid var(--line); display: grid; gap: .6rem; }
</style>
