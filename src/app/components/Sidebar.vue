<script setup lang="ts">
defineProps<{ projectId: string; name: string; section: string }>()
const items = [
  ['all', 'Tout'], ['characters', 'Personnages'], ['scenes', 'Scènes'], ['generations', 'Générations'], ['imports', 'Importations'], ['trash', 'Corbeille'],
] as const
</script>

<template>
  <nav class="side">
    <router-link to="/" class="muted">← Projets</router-link>
    <h3>{{ name }}</h3>
    <router-link v-for="[id, label] in items" :key="id" :to="`/p/${projectId}/${id}`" class="link" :class="{ active: section === id }">{{ label }}</router-link>
  </nav>
</template>

<style scoped>
.side { display: flex; flex-direction: column; gap: .3rem; padding: 1rem; border-right: 1px solid var(--line); min-width: 200px; }
.link { padding: .4rem .6rem; border-radius: 8px; color: var(--text); }
.link.active { background: var(--panel-2); color: var(--accent); }
</style>
