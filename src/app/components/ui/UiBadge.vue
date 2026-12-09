<script setup lang="ts">
withDefaults(defineProps<{ tone?: 'neutral' | 'success' | 'danger' | 'warning' }>(), { tone: 'neutral' })
</script>

<template>
  <span class="tag glass" :class="`tag--${tone}`"><slot /></span>
</template>

<style scoped>
.tag { display: inline-flex; align-items: center; gap: .3rem; width: fit-content; max-width: 100%; padding: .12rem .55rem; border-radius: 9999px; font-size: .6875rem; line-height: 1.45; }
.tag--danger { color: var(--color-critical); }
.tag--warning { color: var(--color-warning); }
.tag--success { color: var(--color-success); }
</style>
