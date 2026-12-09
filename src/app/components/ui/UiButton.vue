<script setup lang="ts">
withDefaults(defineProps<{
  variant?: 'default' | 'primary' | 'ghost' | 'danger' | 'icon' | 'glass'
  type?: 'button' | 'submit' | 'reset'
}>(), { variant: 'default', type: 'button' })
</script>

<template>
  <button :type="type" class="action" :class="`action--${variant}`"><slot /></button>
</template>

<style scoped>
.action { display: inline-flex; align-items: center; justify-content: center; gap: .45rem; min-height: 36px; font-weight: 500; }
.action--primary { background: #fff; color: #000; border-radius: 9999px; padding-inline: 1.1rem; }
.action--primary:hover:not(:disabled) { background: #e6e6e6; }
.action--ghost, .action--icon { background: transparent; }
.action--ghost:hover:not(:disabled), .action--icon:hover:not(:disabled) { background: var(--color-raised); }
.action--danger { background: transparent; color: var(--color-critical); }
.action--danger:hover:not(:disabled) { background: var(--color-raised); }
.action--icon { padding: 0; width: 40px; min-height: 40px; border-radius: 50%; flex: none; }
.action--glass { background: var(--color-glass); -webkit-backdrop-filter: var(--glass-filter); backdrop-filter: var(--glass-filter); box-shadow: inset 0 0 0 1px var(--color-hairline); border-radius: 9999px; }
.action--glass:hover:not(:disabled) { background: rgb(60 60 60 / .8); }
</style>
