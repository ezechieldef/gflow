<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import { buildPrompt } from '../../prompt/build-prompt'
import type { Asset, Character, Ingredient, MediaKind, Ratio } from '../../storage/types'
import { resolveIngredients } from '../services/ingredients'
import type { SubmitInput } from '../services/generation-service'
import { useProject } from '../stores/project'
import { useWorkspace } from '../stores/workspace'
import IngredientPicker from './IngredientPicker.vue'
import type { PickerIngredient } from './ingredient-picker-types'
import MediaCard from './MediaCard.vue'
import UiBadge from './ui/UiBadge.vue'
import UiButton from './ui/UiButton.vue'
import UiIcon from './ui/UiIcon.vue'
import UiRatioPicker from './ui/UiRatioPicker.vue'
import UiSegmented from './ui/UiSegmented.vue'
import { IMAGE_RATIOS, VIDEO_RATIOS } from '../format'

const props = defineProps<{
  projectId: string
  library?: { characters: Character[]; assets: Asset[] }
}>()
const emit = defineEmits<{ submit: [SubmitInput]; import: [File[]] }>()
const ws = useWorkspace()
const proj = props.library ? null : useProject(() => props.projectId)
const libraryItems = computed(() => props.library ?? {
  characters: proj!.characters.value, assets: proj!.assets.value,
})

const text = ref('')
const kind = ref<MediaKind>('image')
const ratio = ref<Ratio>('16:9')
const duration = ref<SubmitInput['durationSec'] | ''>('')
const requestedDuration = computed(() => kind.value === 'video' ? duration.value || undefined : undefined)
const kindOptions = [['image', 'Image'], ['video', 'Vidéo']] as const
const ratioOptions = computed(() => kind.value === 'video' ? VIDEO_RATIOS : IMAGE_RATIOS)
// Une vidéo ne peut être que 9:16 ou 16:9 : on retombe sur 16:9 si le format choisi n'existe pas en vidéo.
watch(kind, k => { if (k === 'video' && !VIDEO_RATIOS.includes(ratio.value as never)) ratio.value = '16:9' })
const ingredients = ref<Ingredient[]>([])
const picking = ref(false)
const picker = useTemplateRef('picker')
const pickerId = useId()
const settingsId = useId()
const edited = ref<string | null>(null)

const preview = computed(() => {
  try {
    const items = resolveIngredients(ws.repos!, ingredients.value)
    return { text: buildPrompt({ text: text.value, kind: kind.value, ratio: ratio.value, durationSec: requestedDuration.value, ingredients: items }).finalPrompt, error: null }
  } catch (e) {
    return { text: '', error: (e as Error).message }
  }
})
const finalPrompt = computed({
  get: () => edited.value ?? preview.value.text,
  set: v => { edited.value = v },
})
const canGenerate = computed(() => !!(text.value.trim() || ingredients.value.length))

const chips = computed(() => ingredients.value.map((ingredient, index) => {
  const { type, refId } = ingredient
  const repo = ws.repos!
  if (type === 'character') {
    const character = repo.getCharacter(refId)
    return { index, label: character?.name ?? '?', assetId: character?.portraitAssetId ?? character?.bodyAssetId, icon: 'person' as const }
  }
  const asset = repo.getAsset(refId)
  return { index, label: asset?.path.split('/').pop() ?? '?', assetId: asset?.id, icon: (asset?.type ?? 'image') as 'image' | 'video' }
}))

async function togglePicker() {
  if (picking.value) { closePicker(); return }
  picking.value = true
  await nextTick()
  picker.value?.showPopover?.()
  picker.value?.querySelector('input')?.focus()
}
function closePicker() {
  picker.value?.hidePopover?.()
  picking.value = false
}
function onPickerToggle(event: Event) {
  if ((event as ToggleEvent).newState === 'closed') picking.value = false
}

function updateIngredients(items: PickerIngredient[]) {
  ingredients.value = items.filter((item): item is Ingredient => item.type !== 'step')
}

// --- Mise en forme : repli au repos, textarea auto-ajusté ---
const focused = ref(false)
const textarea = useTemplateRef<HTMLTextAreaElement>('textarea')
const expanded = computed(() => focused.value || !!text.value || ingredients.value.length > 0 || picking.value)
const settingsLabel = computed(() => kind.value === 'video'
  ? `Vidéo · ${ratio.value} · ${duration.value ? `${duration.value} s` : 'auto'}`
  : `Image · ${ratio.value}`)
function fit() {
  const el = textarea.value
  if (!el) return
  el.style.height = 'auto'
  if (el.scrollHeight) el.style.height = `${Math.min(el.scrollHeight, Math.round(window.innerHeight * .4))}px`
}
watch(text, () => nextTick(fit))
function clear() {
  text.value = ''
  ingredients.value = []
  edited.value = null
  focused.value = false
  textarea.value?.blur()
}
function onImportFiles(files: File[]) { emit('import', files) }
function addAssets(ids: string[]) {
  const known = new Set(ingredients.value.map(i => i.type + i.refId))
  for (const id of ids) if (!known.has('asset' + id)) ingredients.value.push({ type: 'asset', refId: id })
}

function generate() {
  if (!canGenerate.value) return
  emit('submit', {
    projectId: props.projectId, text: text.value, kind: kind.value, ratio: ratio.value,
    ...(requestedDuration.value ? { durationSec: requestedDuration.value } : {}),
    ingredients: [...ingredients.value], finalPromptOverride: edited.value ?? undefined,
  })
  text.value = ''
  ingredients.value = []
  edited.value = null
  picking.value = false
  focused.value = false
}

defineExpose({
  addAssets,
  setIngredients: (v: Ingredient[]) => { ingredients.value = v },
  setText: (v: string) => { text.value = v; edited.value = null },
})
</script>

<template>
  <div class="composer glass" :class="expanded ? 'open' : 'rest'">
    <div :id="pickerId" ref="picker" class="ingredient-popover" popover="auto" @toggle="onPickerToggle">
      <IngredientPicker v-if="picking" :model-value="ingredients" v-bind="libraryItems" @update:model-value="updateIngredients" @import="onImportFiles" />
    </div>
    <div v-if="chips.length" class="chips" aria-label="Ingrédients sélectionnés">
      <span v-for="chip in chips" :key="chip.index" class="ingredient" :title="chip.label">
        <MediaCard class="ingredient-thumb" :asset-id="chip.assetId" mode="chip" :label="chip.label" :placeholder="chip.icon === 'person' ? 'person' : undefined" />
        <span class="type-pin"><UiIcon :name="chip.icon" /></span>
        <button type="button" class="chip-remove" :aria-label="`Retirer ${chip.label}`" :title="`Retirer ${chip.label}`" @click="ingredients.splice(chip.index, 1)"><UiIcon name="close" /></button>
      </span>
    </div>
    <textarea ref="textarea" v-model="text" data-test="text" class="prompt-text" rows="1" aria-label="Prompt" placeholder="Que voulez-vous créer ?" @focus="focused = true" @blur="focused = false" @input="edited = null" />
    <UiButton data-test="plus" variant="icon" class="plus" title="Ajouter des ingrédients" aria-label="Ajouter des ingrédients" :aria-expanded="picking" :aria-controls="pickerId" @click="togglePicker">
      <UiIcon name="plus" />
    </UiButton>
    <div class="right">
      <button v-if="expanded && (text || ingredients.length)" type="button" class="clear" aria-label="Vider le prompt" title="Vider le prompt" @click="clear"><UiIcon name="close" /></button>
      <button type="button" class="pill" :popovertarget="settingsId" aria-haspopup="dialog" data-test="settings">{{ settingsLabel }}</button>
      <UiButton data-test="generate" variant="primary" class="generate" title="Générer" aria-label="Générer" :disabled="!canGenerate" @click="generate">
        <UiIcon name="arrowUp" /><span class="sr-only">Générer</span>
      </UiButton>
    </div>
    <div :id="settingsId" class="settings-popover glass" popover="auto" role="dialog" aria-label="Réglages de génération">
      <div class="setting"><span>Type</span><UiSegmented v-model="kind" :options="kindOptions" label="Type de média" data-test="kind" /></div>
      <div class="setting format"><span>Format</span><UiRatioPicker v-model="ratio" :options="ratioOptions" label="Format" data-test="ratio" /></div>
      <label v-if="kind === 'video'" class="setting" title="Durée demandée à Gemini">
        <span>Durée</span>
        <select v-model="duration" data-test="duration" aria-label="Durée vidéo souhaitée">
          <option value="">Auto</option><option :value="4">4 s</option><option :value="6">6 s</option><option :value="8">8 s</option>
        </select>
      </label>
      <details class="final-prompt">
        <summary>Prompt final envoyé à Gemini</summary>
        <UiBadge v-if="preview.error" tone="danger">{{ preview.error }}</UiBadge>
        <textarea v-model="finalPrompt" data-test="final-prompt" rows="5" aria-label="Prompt final envoyé à Gemini" />
      </details>
    </div>
  </div>
</template>

<style scoped>
.composer { anchor-name: --composer; position: relative; display: grid; align-items: center; gap: .5rem .6rem; padding: .6rem .7rem; border-radius: var(--radius-composer); box-shadow: inset 0 0 0 1px var(--color-hairline), 0 14px 45px #000a; transition: padding 180ms ease; }
.composer.rest { grid-template-columns: auto minmax(0, 1fr) auto; grid-template-areas: "plus text right"; }
.composer.open { grid-template-columns: auto minmax(0, 1fr) auto; grid-template-areas: "ing ing ing" "text text text" "plus . right"; padding: .8rem; }
.chips { grid-area: ing; display: flex; flex-wrap: wrap; gap: .5rem; padding: .1rem .2rem 0; }
.ingredient { position: relative; width: 64px; height: 64px; }
.ingredient-thumb { width: 100%; height: 100%; }
.ingredient-thumb :deep(.media-frame), .ingredient-thumb :deep(.thumb) { border-radius: 12px; height: 100%; }
.type-pin { position: absolute; right: 4px; bottom: 4px; display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; background: #000c; color: #fff; pointer-events: none; }
.type-pin svg { width: 12px; height: 12px; }
.chip-remove { position: absolute; top: -6px; right: -6px; display: grid; place-items: center; width: 22px; min-height: 22px; padding: 0; border-radius: 50%; background: #fff; color: #000; opacity: 0; transition: opacity 150ms ease; }
.chip-remove:hover:not(:disabled) { background: #ddd; }
.chip-remove svg { width: 12px; height: 12px; }
.ingredient:hover .chip-remove, .ingredient:focus-within .chip-remove { opacity: 1; }
.prompt-text { grid-area: text; width: 100%; min-height: 2.6rem; max-height: 40dvh; padding: .55rem .4rem; resize: none; overflow-y: auto; background: transparent; border-radius: 0; font-size: 1rem; line-height: 1.5; outline: none; }
.prompt-text:hover:not(:disabled) { background: transparent; }
.composer.rest .prompt-text { min-height: 2.6rem; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.plus { grid-area: plus; }
.right { grid-area: right; display: flex; align-items: center; gap: .4rem; justify-self: end; }
.clear { display: grid; place-items: center; width: 32px; min-height: 32px; padding: 0; border-radius: 50%; background: transparent; color: var(--color-subtle); }
.clear svg { width: 16px; height: 16px; }
.pill { anchor-name: --pill; min-height: 36px; padding: .2rem .9rem; border-radius: 9999px; background: transparent; color: var(--color-subtle); font-size: .8125rem; white-space: nowrap; }
.pill:hover:not(:disabled) { background: rgb(255 255 255 / .1); color: var(--color-ink); }
.generate { min-height: 40px; width: 40px; flex: none; padding: 0; border-radius: 50%; }
.settings-popover { position: fixed; position-anchor: --pill; inset: auto; bottom: anchor(top); right: anchor(right); margin: 0 0 .6rem; width: min(22rem, calc(100vw - 2rem)); padding: 1rem; border: 0; border-radius: var(--radius-panel); color: var(--color-ink); box-shadow: 0 16px 48px #000a; }
.settings-popover:popover-open { display: grid; gap: .8rem; animation: pop-in 160ms ease; }
.setting { display: flex; align-items: center; justify-content: space-between; gap: 1rem; color: var(--color-subtle); }
.setting.format { display: grid; gap: .3rem; align-items: stretch; }
.setting select { width: auto; min-height: 36px; background: var(--color-raised); color: var(--color-ink); }
.final-prompt { color: var(--color-subtle); font-size: .75rem; }
.final-prompt summary { width: fit-content; padding: .25rem 0; }
.final-prompt textarea { margin-top: .35rem; color: var(--color-ink); max-height: 22dvh; background: var(--color-raised); }
.ingredient-popover { position: fixed; position-anchor: --composer; inset: auto; bottom: anchor(top); left: anchor(left); width: anchor-size(width); margin: 0 0 .5rem; padding: 0; background: transparent; border: 0; color: var(--color-ink); overflow: visible; }
@keyframes pop-in { from { opacity: 0; transform: translateY(6px); } }
@media (max-width: 550px) { .composer { border-radius: 22px; } .pill { padding-inline: .5rem; } }
</style>
