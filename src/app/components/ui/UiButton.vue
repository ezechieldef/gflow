<script setup lang="ts">
withDefaults(defineProps<{
  variant?: 'default' | 'primary' | 'ghost' | 'danger' | 'icon'
  type?: 'button' | 'submit' | 'reset'
}>(), { variant: 'default', type: 'button' })
</script>

<template>
  <button :type="type" class="action" :class="`action--${variant}`"><slot /></button>
</template>

<style scoped>
.action { display: inline-flex; align-items: center; justify-content: center; gap: .45rem; min-height: 36px; font-weight: 550; }
.action--primary { background: var(--color-violet-solid); border-color: transparent; color: white; }
.action--ghost, .action--icon { background: transparent; border-color: transparent; }
.action--ghost:hover:not(:disabled), .action--icon:hover:not(:disabled) { background: var(--color-raised); }
.action--danger { color: var(--color-critical); }
.action--icon { padding: 0; width: 36px; flex: none; }
</style>
