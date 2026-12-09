<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
defineProps<{ projectId: string; section: string; collapsed: boolean }>()

const items = [
  ['all', 'Tout', 'gallery'], ['characters', 'Personnages', 'person'], ['storyboards', 'Storyboards', 'storyboard'], ['montages', 'Montages', 'montage'],
  ['generations', 'Générations', 'spark'], ['imports', 'Importations', 'upload'], ['trash', 'Corbeille', 'trash'],
] as const
</script>

<template>
  <nav class="side" :class="{ collapsed }" aria-label="Navigation du projet">
    <router-link to="/" class="brand" aria-label="Atelier — Projets" title="Projets">
      <span class="brand-icon"><UiIcon name="atelier" /></span><span class="nav-label">Atelier</span>
    </router-link>
    <router-link to="/" class="nav-item home" title="Projets">
      <UiIcon name="home" /><span class="nav-label">Projets</span>
    </router-link>
    <router-link v-for="[id, label, icon] in items" :key="id" :to="`/p/${projectId}/${id}`" class="nav-item" :class="{ active: section === id }" :aria-current="section === id ? 'page' : undefined" :title="label">
      <UiIcon :name="icon" /><span class="nav-label">{{ label }}</span>
    </router-link>
  </nav>
</template>

<style scoped>
.side { position: sticky; top: 0; height: 100dvh; display: flex; flex-direction: column; gap: .3rem; padding: 0 .625rem .625rem; overflow: auto; border-right: 1px solid var(--color-outline); background: var(--color-surface); }
.brand, .nav-item { display: flex; align-items: center; gap: .7rem; white-space: nowrap; }
.brand { flex: none; min-height: 65px; padding-inline: .45rem; color: var(--color-ink); font-weight: 700; font-size: 1rem; }
.brand-icon { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 10px; background: var(--color-violet-solid); color: white; }
.nav-item { min-height: 40px; padding-inline: .65rem; color: var(--color-subtle); border-radius: var(--radius-control); font-size: .8125rem; }
.home { margin-bottom: .65rem; }
.nav-item svg { flex: none; width: 18px; height: 18px; }
.nav-item:hover, .nav-item.active { background: var(--color-raised); color: var(--color-ink); }
.nav-item.active svg { color: var(--color-violet); }
.collapsed .nav-item, .collapsed .brand { justify-content: center; padding-inline: 0; }
.collapsed .nav-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (max-width: 480px) { .side { padding-inline: .25rem; } }
</style>
