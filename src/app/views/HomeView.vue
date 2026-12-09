<script setup lang="ts">
import { computed, ref } from 'vue'
import { useWorkspace } from '../stores/workspace'
import MediaCard from '../components/MediaCard.vue'
import UiButton from '../components/ui/UiButton.vue'
import UiDialog from '../components/ui/UiDialog.vue'
import UiIcon from '../components/ui/UiIcon.vue'
import UiInput from '../components/ui/UiInput.vue'
import UiMenu from '../components/ui/UiMenu.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'

const ws = useWorkspace()
const tick = ref(0)
const projects = computed(() => (tick.value, ws.repos!.listProjects()))
const newName = ref('')
const creating = ref(false)
const previews = computed(() => new Map(projects.value.map(p => [p.id, ws.repos!.listAssets(p.id)[0]])))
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
      <UiButton data-test="new-project" variant="primary" @click="creating = true"><UiIcon name="plus" /> Nouveau projet</UiButton>
    </header>
    <div class="home-content">
      <h1 class="sr-only">Projets</h1>
      <div v-if="projects.length === 0" class="home-empty">
        <UiIcon name="folder" />
        <p class="muted">Créez votre premier projet pour commencer.</p>
      </div>
      <div v-else class="project-cards">
        <article v-for="p in projects" :key="p.id" class="project-card">
          <router-link :to="`/p/${p.id}/all`" :aria-label="p.name" class="project-cover">
            <MediaCard v-if="previews.get(p.id)" :asset="previews.get(p.id)" mode="cover" />
            <UiIcon v-else name="folder" />
          </router-link>
          <div class="project-info">
            <UiInput v-if="renaming === p.id" v-model="renameValue" data-test="rename-input" aria-label="Nom du projet" autofocus @blur="commitRename" @keydown.enter="commitRename" @keydown.esc="renaming = null" />
            <router-link v-else :to="`/p/${p.id}/all`" class="project-name"><strong>{{ p.name }}</strong></router-link>
          </div>
          <div class="project-actions glass">
            <UiMenu label="Actions du projet" icon="more">
              <button type="button" role="menuitem" :data-test="`rename-${p.id}`" @click="startRename(p.id, p.name)">Renommer</button>
              <button type="button" role="menuitem" class="danger" :data-test="`delete-${p.id}`" @click="deleting = p.id">Supprimer</button>
            </UiMenu>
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
.home-header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 1rem clamp(1rem, 4vw, 3rem); }
.home-brand { display: inline-flex; align-items: center; gap: .6rem; font-size: 1.125rem; font-weight: 500; }
.home-content { max-width: 96rem; padding: .5rem clamp(1rem, 4vw, 3rem) 3rem; margin-inline: auto; }
.home-empty { margin-top: 2rem; min-height: 40dvh; display: grid; place-content: center; justify-items: center; gap: .9rem; text-align: center; }
.home-empty svg { width: 36px; height: 36px; color: var(--color-subtle); }
.project-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr)); gap: 16px; }
.project-card { position: relative; aspect-ratio: 16 / 10; overflow: hidden; background: var(--color-surface); border-radius: var(--radius-panel); }
.project-cover { position: absolute; inset: 0; display: grid; place-items: center; background: var(--color-surface); color: var(--color-subtle); }
.project-cover > svg { width: 38px; height: 38px; }
.project-cover :deep(.media-card) { width: 100%; height: 100%; }
.project-cover :deep(.media-frame), .project-cover :deep(.thumb) { height: 100%; border-radius: 0; }
.project-info { position: absolute; inset: auto 0 0; padding: 2.5rem 1rem .85rem; background: linear-gradient(transparent, #000d); pointer-events: none; }
.project-info > * { pointer-events: auto; }
.project-name { display: block; color: var(--color-ink); overflow-wrap: anywhere; font-size: 1rem; }
.project-name strong { font-weight: 500; }
.project-actions { position: absolute; top: .6rem; right: .6rem; display: flex; border-radius: 9999px; opacity: 0; transition: opacity 180ms ease; }
.project-actions :deep(.menu-trigger) { width: 32px; min-height: 32px; }
.project-card:hover .project-actions, .project-card:focus-within .project-actions { opacity: 1; }
.danger { color: var(--color-critical); }
</style>
