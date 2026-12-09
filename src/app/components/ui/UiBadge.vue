<script setup lang="ts">
withDefaults(defineProps<{ tone?: 'neutral' | 'success' | 'danger' | 'warning' }>(), { tone: 'neutral' })
</script>

<template>
  <span class="tag" :class="`tag--${tone}`"><slot /></span>
</template>

<style scoped>
.tag { display: inline-flex; align-items: center; gap: .3rem; width: fit-content; max-width: 100%; padding: .16rem .55rem; border: 1px solid var(--color-outline); border-radius: 999px; background: var(--color-raised); font-size: .75rem; line-height: 1.45; }
.tag--danger { color: var(--color-critical); }
.tag--warning { color: var(--color-warning); }
.tag--success { color: var(--color-success); }
</style>
