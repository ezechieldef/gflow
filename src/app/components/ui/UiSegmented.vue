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
.segment { display: inline-flex; gap: 2px; padding: 3px; border: 1px solid var(--color-outline); border-radius: var(--radius-control); background: var(--color-canvas); }
.segment button { min-height: 30px; padding: .2rem .6rem; background: transparent; border-color: transparent; color: var(--color-subtle); font-size: .8125rem; }
.segment button[aria-pressed="true"] { background: var(--color-raised); color: var(--color-ink); }
</style>
