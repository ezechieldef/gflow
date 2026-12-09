<script setup lang="ts">
import { ref } from 'vue'
import Sidebar from './Sidebar.vue'
import UiButton from './ui/UiButton.vue'
import UiIcon from './ui/UiIcon.vue'

defineProps<{ projectId: string; name: string; section: string }>()
const collapsed = ref(typeof matchMedia !== 'undefined' && matchMedia('(max-width: 800px)').matches)
</script>

<template>
  <div class="app-shell" :class="{ collapsed }">
    <Sidebar :project-id="projectId" :section="section" :collapsed="collapsed" />
    <div class="shell-body">
      <header class="project-header">
        <UiButton variant="icon" :aria-label="collapsed ? 'Déployer la navigation' : 'Réduire la navigation'" :aria-expanded="!collapsed" @click="collapsed = !collapsed">
          <UiIcon name="panel" />
        </UiButton>
        <h1>{{ name }}</h1>
      </header>
      <slot />
    </div>
  </div>
</template>

<style scoped>
.app-shell { display: grid; grid-template-columns: var(--rail-width) minmax(0, 1fr); min-height: 100dvh; --rail-width: 12rem; }
.app-shell.collapsed { --rail-width: 4rem; }
.shell-body { display: flex; flex-direction: column; min-width: 0; }
.project-header { display: flex; gap: .65rem; align-items: center; min-height: 65px; padding: .65rem clamp(.5rem, 2.6vw, 2.25rem); border-bottom: 1px solid var(--color-outline); }
.project-header h1 { margin: 0; font-size: 1rem; overflow-wrap: anywhere; }
@media (max-width: 480px) { .app-shell.collapsed { --rail-width: 3rem; } }
</style>
