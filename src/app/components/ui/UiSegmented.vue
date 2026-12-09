<script setup lang="ts" generic="T extends string">
defineProps<{ options: readonly (readonly [T, string])[]; label: string }>()
const model = defineModel<T>({ required: true })
</script>

<template>
  <div class="segment" role="group" :aria-label="label">
    <button v-for="[value, title] in options" :key="value" type="button" :aria-pressed="model === value" @click="model = value">
      {{ title }}
    </button>
  </div>
</template>

<style scoped>
.segment { display: inline-flex; gap: 2px; padding: 3px; border-radius: 9999px; background: var(--color-surface); }
.segment button { min-height: 32px; padding: .2rem .8rem; background: transparent; border-radius: 9999px; color: var(--color-subtle); font-size: .8125rem; }
.segment button:hover:not(:disabled) { background: var(--color-raised); }
.segment button[aria-pressed="true"] { background: var(--color-overlay); color: #fff; }
</style>
