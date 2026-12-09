<script setup lang="ts">
import type { Ratio } from '../../../storage/types'

// Liste de formats avec une silhouette à l'échelle de chacun (comme le sélecteur « Format » de Flow).
defineProps<{ options: readonly Ratio[]; label?: string }>()
const model = defineModel<Ratio>({ required: true })
const shape = (ratio: Ratio) => {
  const [w, h] = ratio.split(':').map(Number)
  const k = 18 / Math.max(w, h)
  return { width: `${Math.round(w * k)}px`, height: `${Math.round(h * k)}px` }
}
</script>

<template>
  <div class="ratios" role="group" :aria-label="label ?? 'Format'">
    <button v-for="r in options" :key="r" type="button" class="ratio-option" :data-ratio="r" :aria-pressed="model === r" @click="model = r">
      <span class="ratio-icon"><span class="ratio-shape" :style="shape(r)" /></span>{{ r }}
    </button>
  </div>
</template>

<style scoped>
.ratios { display: grid; gap: 1px; }
.ratio-option { display: flex; align-items: center; gap: .8rem; width: 100%; min-height: 40px; padding: .3rem .6rem; background: transparent; border-radius: 10px; text-align: start; font-size: .9375rem; color: var(--color-subtle); }
.ratio-option:hover:not(:disabled) { background: var(--color-overlay); color: var(--color-ink); }
.ratio-option[aria-pressed="true"] { background: var(--color-overlay); color: #fff; }
.ratio-icon { display: grid; place-items: center; width: 24px; height: 24px; flex: none; }
.ratio-shape { display: block; border: 2px solid currentColor; border-radius: 4px; box-sizing: border-box; }
</style>
