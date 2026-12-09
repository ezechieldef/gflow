<script setup lang="ts">
import UiIcon from './UiIcon.vue'

// En-tête minimal des pages de détail : ← titre … actions.
defineProps<{ backTo: string; backLabel?: string }>()
</script>

<template>
  <header class="topbar">
    <router-link :to="backTo" class="topbar-back" :aria-label="backLabel ?? 'Retour'" :title="backLabel ?? 'Retour'"><UiIcon name="back" /></router-link>
    <div class="topbar-title"><slot name="title" /></div>
    <div class="topbar-actions"><slot /></div>
  </header>
</template>

<style scoped>
.topbar { display: flex; align-items: center; gap: .6rem; min-height: 64px; padding: .5rem clamp(.5rem, 2vw, 1.5rem); }
.topbar-back { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; color: var(--color-ink); }
.topbar-back:hover { background: var(--color-raised); }
.topbar-title { flex: 1; min-width: 0; font-size: 1.125rem; font-weight: 500; overflow-wrap: anywhere; }
.topbar-actions { display: flex; align-items: center; gap: .4rem; flex-wrap: wrap; justify-content: end; }
</style>
