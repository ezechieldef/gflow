<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Asset, Character, Ingredient, Scene } from '../../storage/types'

const props = defineProps<{ characters: Character[]; scenes: Scene[]; assets: Asset[]; modelValue: Ingredient[] }>()
const emit = defineEmits<{ 'update:modelValue': [Ingredient[]] }>()

const TABS = [
  ['all', 'Tout'], ['characters', 'Personnages'], ['scenes', 'Scènes'], ['images', 'Images'], ['videos', 'Vidéos'], ['imports', 'Importations'],
] as const
const tab = ref<(typeof TABS)[number][0]>('all')
const search = ref('')

interface Entry { type: Ingredient['type']; refId: string; label: string; tabs: string[]; assetId?: string }
const entries = computed<Entry[]>(() => [
  ...props.characters.map(c => ({ type: 'character' as const, refId: c.id, label: c.name, tabs: ['characters'], assetId: c.portraitAssetId ?? undefined })),
  ...props.scenes.map(s => ({ type: 'scene' as const, refId: s.id, label: s.name, tabs: ['scenes'], assetId: s.assetId ?? undefined })),
  ...props.assets.map(a => ({
    type: 'asset' as const, refId: a.id, label: a.path.split('/').pop()!, assetId: a.id,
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
  <div class="card picker">
    <input v-model="search" data-test="search" placeholder="Rechercher…" />
    <div class="row tabs">
      <button v-for="[id, label] in TABS" :key="id" :data-test="`tab-${id}`" :class="{ primary: tab === id }" @click="tab = id">{{ label }}</button>
    </div>
    <p v-if="shown.length === 0" class="muted">Rien à afficher.</p>
    <div class="list">
      <button v-for="e in shown" :key="e.type + e.refId" data-test="item" class="item" :class="{ on: selected(e) }" @click="toggle(e)">{{ e.label }}</button>
    </div>
  </div>
</template>

<style scoped>
.picker { display: grid; gap: .6rem; max-height: 320px; overflow: auto; }
.tabs { flex-wrap: wrap; }
.list { display: flex; flex-wrap: wrap; gap: .4rem; }
.item.on { border-color: var(--accent); background: var(--accent-2); }
</style>
