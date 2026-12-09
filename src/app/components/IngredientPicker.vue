<script setup lang="ts">
import { computed, ref } from 'vue'
import MediaCard from './MediaCard.vue'
import UiButton from './ui/UiButton.vue'
import type { Asset, Character, Ingredient, Scene } from '../../storage/types'

const props = defineProps<{ characters: Character[]; scenes: Scene[]; assets: Asset[]; modelValue: Ingredient[] }>()
const emit = defineEmits<{ 'update:modelValue': [Ingredient[]] }>()

const TABS = [
  ['all', 'Tout'], ['characters', 'Personnages'], ['scenes', 'Scènes'], ['images', 'Images'], ['videos', 'Vidéos'], ['imports', 'Importations'],
] as const
const tab = ref<(typeof TABS)[number][0]>('all')
const search = ref('')

interface Entry { type: Ingredient['type']; refId: string; label: string; tabs: string[]; assetId?: string; asset?: Asset }
const entries = computed<Entry[]>(() => [
  ...props.characters.map(c => ({ type: 'character' as const, refId: c.id, label: c.name, tabs: ['characters'], assetId: c.portraitAssetId ?? c.bodyAssetId ?? undefined })),
  ...props.scenes.map(s => ({ type: 'scene' as const, refId: s.id, label: s.name, tabs: ['scenes'], assetId: s.assetId ?? undefined })),
  ...props.assets.map(a => ({
    type: 'asset' as const, refId: a.id, label: a.path.split('/').pop()!, asset: a,
    tabs: [a.type === 'image' ? 'images' : 'videos', ...(a.origin === 'import' ? ['imports'] : [])],
  })),
])
const shown = computed(() => entries.value.filter(e =>
  (tab.value === 'all' || e.tabs.includes(tab.value)) && e.label.toLowerCase().includes(search.value.trim().toLowerCase())))

const selected = (e: Entry) => props.modelValue.some(i => i.type === e.type && i.refId === e.refId)
function toggle(e: Entry) {
  const next = selected(e)
    ? props.modelValue.filter(i => !(i.type === e.type && i.refId === e.refId))
    : [...props.modelValue, { type: e.type, refId: e.refId }]
  emit('update:modelValue', next)
}
</script>

<template>
  <div class="picker">
    <input v-model="search" data-test="search" aria-label="Rechercher des ingrédients" placeholder="Rechercher…" />
    <div class="row tabs">
      <UiButton v-for="[id, label] in TABS" :key="id" :data-test="`tab-${id}`" :variant="tab === id ? 'primary' : 'ghost'" :aria-pressed="tab === id" @click="tab = id">{{ label }}</UiButton>
    </div>
    <p v-if="shown.length === 0" class="muted">Rien à afficher.</p>
    <div class="list">
      <button v-for="e in shown" :key="e.type + e.refId" data-test="item" class="item" :class="{ on: selected(e) }" :aria-pressed="selected(e)" @click="toggle(e)">
        <MediaCard :asset-id="e.assetId" :asset="e.asset" :label="e.label" mode="compact" :placeholder="e.type === 'character' ? 'person' : e.type === 'scene' ? 'scene' : undefined" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.picker { display: grid; gap: .55rem; max-height: min(42dvh, 24rem); overflow: auto; padding: .8rem; border: 1px solid var(--color-outline); border-radius: var(--radius-panel); background: var(--color-surface); box-shadow: 0 14px 45px #0009; }
.tabs { flex-wrap: wrap; gap: .15rem; }
.tabs button { min-height: 30px; font-size: .75rem; }
.list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 7.25rem), 1fr)); align-items: start; gap: .4rem; }
.item { min-width: 0; padding: .2rem; text-align: left; background: var(--color-canvas); }
.item.on { border-color: var(--color-violet); background: #302746; }
</style>
