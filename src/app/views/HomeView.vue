<script setup lang="ts">
import { computed, ref } from 'vue'
import { useWorkspace } from '../stores/workspace'
import AssetThumb from '../components/AssetThumb.vue'
import UiButton from '../components/ui/UiButton.vue'
import UiDialog from '../components/ui/UiDialog.vue'
import UiIcon from '../components/ui/UiIcon.vue'
import UiInput from '../components/ui/UiInput.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'

const ws = useWorkspace()
const tick = ref(0)
const projects = computed(() => (tick.value, ws.repos!.listProjects()))
const newName = ref('')
const creating = ref(false)
const previews = computed(() => new Map(projects.value.map(p => [p.id, ws.repos!.listAssets(p.id).find(asset => asset.type === 'image')])))
const renaming = ref<string | null>(null)
const renameValue = ref('')
const deleting = ref<string | null>(null)

function create() {
  const n = newName.value.trim()
  if (!n) return
  ws.repos!.createProject(n)
  closeCreate()
  tick.value++
}
function closeCreate() { creating.value = false; newName.value = '' }
function startRename(id: string, name: string) { renaming.value = id; renameValue.value = name }
function commitRename() {
  const n = renameValue.value.trim()
  if (renaming.value && n) ws.repos!.renameProject(renaming.value, n)
  renaming.value = null
  tick.value++
}
async function confirmDelete() {
  if (deleting.value) await ws.repos!.trash('project', deleting.value)
  deleting.value = null
  tick.value++
}
</script>

<template>
  <main class="home-page">
    <header class="home-header">
      <span class="home-brand"><UiIcon name="atelier" /> Atelier</span>
    </header>
    <div class="home-content">
      <div class="row justify-between flex-wrap">
        <h1>Projets</h1>
        <UiButton data-test="new-project" variant="primary" @click="creating = true"><UiIcon name="plus" /> Nouveau projet</UiButton>
      </div>
      <div v-if="projects.length === 0" class="home-empty">
        <UiIcon name="folder" />
        <p class="muted">Créez votre premier projet pour commencer.</p>
      </div>
      <div v-else class="project-cards">
        <article v-for="p in projects" :key="p.id" class="project-card">
          <router-link :to="`/p/${p.id}/all`" :aria-label="p.name" class="project-cover">
            <AssetThumb v-if="previews.get(p.id)" :asset-id="previews.get(p.id)?.id" />
            <UiIcon v-else name="folder" />
          </router-link>
          <div class="project-info">
            <UiInput v-if="renaming === p.id" v-model="renameValue" data-test="rename-input" aria-label="Nom du projet" autofocus @blur="commitRename" @keydown.enter="commitRename" @keydown.esc="renaming = null" />
            <router-link v-else :to="`/p/${p.id}/all`" class="project-name"><strong>{{ p.name }}</strong><UiIcon name="arrowRight" /></router-link>
            <div class="row flex-wrap">
              <UiButton variant="ghost" :data-test="`rename-${p.id}`" @click="startRename(p.id, p.name)">Renommer</UiButton>
              <UiButton variant="danger" :data-test="`delete-${p.id}`" @click="deleting = p.id">Supprimer</UiButton>
            </div>
          </div>
        </article>
      </div>
    </div>
    <UiDialog v-if="creating" title="Nouveau projet" @close="closeCreate">
      <UiInput v-model="newName" data-test="new-name" placeholder="Nom du nouveau projet" aria-label="Nom du nouveau projet" autofocus @keydown.enter="create" />
      <div class="row justify-end">
        <UiButton @click="closeCreate">Annuler</UiButton>
        <UiButton data-test="create" variant="primary" :disabled="!newName.trim()" @click="create">Créer</UiButton>
      </div>
    </UiDialog>
    <ConfirmDialog v-if="deleting" message="Déplacer ce projet dans la corbeille ?" confirm-label="Supprimer" @confirm="confirmDelete" @cancel="deleting = null" />
  </main>
</template>

<style scoped>
.home-header { border-bottom: 1px solid var(--color-outline); padding: 1rem clamp(1rem, 4vw, 3rem); }
.home-brand { display: inline-flex; align-items: center; gap: .6rem; font-size: 1rem; font-weight: 700; }
.home-brand svg { color: var(--color-violet); }
.home-content { max-width: 90rem; padding: clamp(1rem, 4vw, 3rem); margin-inline: auto; }
.home-content h1 { margin: 0; }
.home-empty { margin-top: 2rem; min-height: 15rem; display: grid; place-content: center; justify-items: center; gap: .9rem; border: 1px dashed var(--color-outline); border-radius: var(--radius-panel); text-align: center; }
.home-empty svg { color: var(--color-violet); width: 36px; height: 36px; }
.project-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr)); gap: 1rem; margin-top: 1.5rem; }
.project-card { background: var(--color-surface); border: 1px solid var(--color-outline); border-radius: var(--radius-panel); overflow: hidden; }
.project-cover { display: grid; aspect-ratio: 16 / 9; place-items: center; overflow: hidden; background: radial-gradient(ellipse at bottom, #31274b, var(--color-raised) 72%); }
.project-cover > svg { width: 38px; height: 38px; }
.project-cover :deep(.thumb) { width: 100%; height: 100%; border-radius: 0; }
.project-info { display: grid; gap: .5rem; padding: .65rem; }
.project-name { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: .25rem .35rem; color: var(--color-ink); overflow-wrap: anywhere; }
.project-name svg { flex: none; color: var(--color-subtle); }
</style>
