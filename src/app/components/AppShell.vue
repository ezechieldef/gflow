<script setup lang="ts">
import { ref, watch } from 'vue'
import { useWorkspace } from '../stores/workspace'
import Sidebar from './Sidebar.vue'
import UiButton from './ui/UiButton.vue'
import UiDialog from './ui/UiDialog.vue'
import UiInput from './ui/UiInput.vue'

// `detail` : pages plein écran (génération, personnage…) — le menu démarre replié en rail.
const props = defineProps<{ projectId: string; name: string; section: string; detail?: boolean }>()
const emit = defineEmits<{ renamed: [name: string] }>()
const ws = useWorkspace()
const collapsed = ref(!!props.detail || (typeof matchMedia !== 'undefined' && matchMedia('(max-width: 800px)').matches))
const shownName = ref(props.name)
watch(() => props.name, n => { shownName.value = n })

const renaming = ref(false)
const draft = ref('')
function startRename() { draft.value = shownName.value; renaming.value = true }
function commitRename() {
  const n = draft.value.trim()
  if (n) { ws.repos!.renameProject(props.projectId, n); shownName.value = n; emit('renamed', n) }
  renaming.value = false
}
</script>

<template>
  <div class="app-shell" :class="{ collapsed }">
    <Sidebar :project-id="projectId" :name="shownName" :section="section" :collapsed="collapsed" @toggle="collapsed = !collapsed" @rename="startRename" />
    <div class="shell-body">
      <header v-if="$slots.toolbar" class="toolbar"><slot name="toolbar" /></header>
      <slot />
    </div>
    <UiDialog v-if="renaming" title="Renommer le projet" @close="renaming = false">
      <UiInput v-model="draft" data-test="project-name-input" aria-label="Nom du projet" autofocus @keydown.enter="commitRename" />
      <div class="row justify-end">
        <UiButton @click="renaming = false">Annuler</UiButton>
        <UiButton variant="primary" :disabled="!draft.trim()" @click="commitRename">Renommer</UiButton>
      </div>
    </UiDialog>
  </div>
</template>

<style scoped>
.app-shell { display: grid; grid-template-columns: var(--rail-width) minmax(0, 1fr); min-height: 100dvh; --rail-width: 14rem; }
.app-shell.collapsed { --rail-width: 4.5rem; }
.shell-body { display: flex; flex-direction: column; min-width: 0; }
.toolbar { display: flex; align-items: center; gap: .6rem; min-height: 64px; padding: .5rem clamp(.5rem, 2.6vw, 2rem); }
@media (max-width: 480px) { .app-shell.collapsed { --rail-width: 3rem; } }
</style>
