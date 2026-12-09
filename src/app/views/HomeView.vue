<script setup lang="ts">
import { computed, ref } from 'vue'
import { useWorkspace } from '../stores/workspace'
import ConfirmDialog from '../components/ConfirmDialog.vue'

const ws = useWorkspace()
const tick = ref(0)
const projects = computed(() => (tick.value, ws.repos!.listProjects()))
const newName = ref('')
const renaming = ref<string | null>(null)
const renameValue = ref('')
const deleting = ref<string | null>(null)

function create() {
  const n = newName.value.trim()
  if (!n) return
  ws.repos!.createProject(n)
  newName.value = ''
  tick.value++
}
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
  <div class="page">
    <h1>Atelier</h1>
    <div class="row" style="margin: 1rem 0">
      <input v-model="newName" data-test="new-name" placeholder="Nom du nouveau projet" @keydown.enter="create" />
      <button data-test="create" class="primary" @click="create">Créer</button>
    </div>
    <p v-if="projects.length === 0" class="muted">Créez votre premier projet pour commencer.</p>
    <div class="grid" style="grid-template-columns: 1fr">
      <div v-for="p in projects" :key="p.id" class="card row" style="justify-content: space-between">
        <template v-if="renaming === p.id">
          <input v-model="renameValue" data-test="rename-input" autofocus @keydown.enter="commitRename" @keydown.esc="renaming = null" />
        </template>
        <router-link v-else :to="`/p/${p.id}/all`"><strong>{{ p.name }}</strong></router-link>
        <span class="row">
          <button :data-test="`rename-${p.id}`" @click="startRename(p.id, p.name)">Renommer</button>
          <button :data-test="`delete-${p.id}`" class="danger" @click="deleting = p.id">Supprimer</button>
        </span>
      </div>
    </div>
    <ConfirmDialog v-if="deleting" message="Déplacer ce projet dans la corbeille ?" confirm-label="Supprimer" @confirm="confirmDelete" @cancel="deleting = null" />
  </div>
</template>
