<script setup lang="ts">
import { onMounted, watch } from 'vue'
import { useWorkspace } from './stores/workspace'
import { useTasks } from './stores/tasks'
import FolderGate from './views/FolderGate.vue'

const ws = useWorkspace()
onMounted(() => ws.init())
// Démarre le service de génération dès qu'un dossier est ouvert (récupère aussi les résultats arrivés app fermée).
watch(() => ws.status, s => { if (s === 'ready') useTasks().start() }, { immediate: true })
</script>

<template>
  <div v-if="ws.writeError" class="banner row" data-test="write-error" style="justify-content: space-between; margin: .5rem">
    <span>Enregistrement impossible : {{ ws.writeError }} Vos modifications sont gardées en mémoire — ne fermez pas l’onglet.</span>
    <button @click="ws.retryWrite()">Réautoriser et réessayer</button>
  </div>
  <RouterView v-if="ws.status === 'ready'" />
  <FolderGate v-else />
</template>
