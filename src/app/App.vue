<script setup lang="ts">
import { onMounted } from 'vue'
import { useWorkspace } from './stores/workspace'
import { useTasks } from './stores/tasks'
import FolderGate from './views/FolderGate.vue'

const ws = useWorkspace()
onMounted(async () => {
  await ws.init()
  if (ws.status === 'ready') useTasks().start()
})
</script>

<template>
  <RouterView v-if="ws.status === 'ready'" />
  <FolderGate v-else />
</template>
