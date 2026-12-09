<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import MediaCard from './MediaCard.vue'
import UiIcon from './ui/UiIcon.vue'
import type { Asset, Character } from '../../storage/types'
import type { PickerIngredient } from './ingredient-picker-types'

const props = defineProps<{
  characters: Character[]; assets: Asset[]; modelValue?: PickerIngredient[]
  steps?: { id: string; label: string; assetId?: string }[]
  single?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [PickerIngredient[]]; select: [PickerIngredient, Asset?]; import: [File[]] }>()

const tabs = computed(() => [
  ['all', 'Tout'], ['characters', 'Personnages'], ...(props.steps ? [['steps', 'Étapes']] : []),
  ['images', 'Images'], ['videos', 'Vidéos'], ['imports', 'Importations'],
])
const tab = ref('all')
const search = ref('')
const fileInput = useTemplateRef<HTMLInputElement>('fileInput')
function onFiles(e: Event) {
  const input = e.target as HTMLInputElement
  if (input.files?.length) emit('import', [...input.files])
  input.value = ''
}

interface Entry extends Pick<PickerIngredient, 'type' | 'refId'> { label: string; tabs: string[]; assetId?: string; asset?: Asset }
const entries = computed<Entry[]>(() => [
  ...props.characters.map(c => ({ type: 'character' as const, refId: c.id, label: c.name, tabs: ['characters'], assetId: c.portraitAssetId ?? c.bodyAssetId ?? undefined })),
  ...(props.steps ?? []).map(s => ({ type: 'step' as const, refId: s.id, label: s.label, tabs: ['steps'], assetId: s.assetId })),
  ...props.assets.map(a => ({
    type: 'asset' as const, refId: a.id, label: a.path.split('/').pop()!, asset: a,
    tabs: [a.type === 'image' ? 'images' : 'videos', ...(a.origin === 'import' ? ['imports'] : [])],
  })),
])
const shown = computed(() => entries.value.filter(e =>
  (tab.value === 'all' || e.tabs.includes(tab.value)) && e.label.toLowerCase().includes(search.value.trim().toLowerCase())))

const selected = (e: Entry) => (props.modelValue ?? []).some(i => i.type === e.type && i.refId === e.refId)
function toggle(e: Entry) {
  const item = { type: e.type, refId: e.refId }
  if (props.single) { emit('select', item, e.asset); return }
  const current = props.modelValue ?? []
  const next = selected(e)
    ? current.filter(i => !(i.type === e.type && i.refId === e.refId))
    : [...current, item]
  emit('update:modelValue', next)
}

</script>

<template>
  <div class="picker glass">
    <label class="search"><UiIcon name="search" /><input v-model="search" data-test="search" aria-label="Rechercher des ingrédients" placeholder="Rechercher…" /></label>
    <div class="tabs" role="group" aria-label="Catégories">
      <button v-for="[id, label] in tabs" :key="id" type="button" :data-test="`tab-${id}`" :aria-pressed="tab === id" @click="tab = id">{{ label }}</button>
    </div>
    <p v-if="shown.length === 0" class="muted">Rien à afficher.</p>
    <div class="list">
      <button v-if="!single" type="button" class="item import" data-test="picker-import" @click="fileInput?.click()"><UiIcon name="upload" /><span>Importer des fichiers</span></button>
      <input v-if="!single" ref="fileInput" class="sr-only" type="file" multiple accept="image/*,video/*" tabindex="-1" aria-label="Importer des fichiers" @change="onFiles" />
      <button v-for="e in shown" :key="e.type + e.refId" type="button" data-test="item" class="item" :class="{ on: selected(e) }" :aria-pressed="single ? undefined : selected(e)" :title="e.label" @click="toggle(e)">
        <MediaCard :asset-id="e.assetId" :asset="e.asset" :type="e.type === 'step' ? 'video' : undefined" :label="e.label" mode="compact" :placeholder="e.type === 'character' ? 'person' : undefined" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.picker { display: grid; gap: .65rem; max-height: min(46dvh, 26rem); overflow: auto; padding: .9rem; border-radius: var(--radius-panel); box-shadow: inset 0 0 0 1px var(--color-hairline), 0 14px 45px #000a; }
.search { display: flex; align-items: center; gap: .5rem; padding: 0 .9rem; border-radius: 9999px; background: var(--color-surface); color: var(--color-subtle); }
.search svg { flex: none; width: 16px; height: 16px; }
.search input { background: transparent; outline: none; min-height: 38px; }
.tabs { display: flex; flex-wrap: wrap; gap: 2px; padding: 3px; border-radius: 9999px; background: var(--color-surface); width: fit-content; max-width: 100%; }
.tabs button { min-height: 30px; padding: .15rem .75rem; border-radius: 9999px; background: transparent; color: var(--color-subtle); font-size: .75rem; }
.tabs button:hover:not(:disabled) { background: var(--color-raised); }
.tabs button[aria-pressed="true"] { background: var(--color-overlay); color: #fff; }
.list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 6.5rem), 1fr)); align-items: start; gap: .5rem; }
.item { min-width: 0; padding: 0; text-align: left; background: transparent; border-radius: 12px; }
.item:hover:not(:disabled) { background: transparent; opacity: .85; }
.item.on { outline: 2px solid #fff; outline-offset: 0; }
.item.import { display: grid; place-content: center; justify-items: center; gap: .3rem; aspect-ratio: 4 / 3; background: var(--color-surface); color: var(--color-subtle); font-size: .75rem; text-align: center; }
.item.import:hover:not(:disabled) { background: var(--color-raised); opacity: 1; }
</style>
