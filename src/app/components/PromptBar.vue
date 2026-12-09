<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef } from 'vue'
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
import UiSegmented from './ui/UiSegmented.vue'

const props = defineProps<{
  projectId: string
  library?: { characters: Character[]; assets: Asset[] }
}>()
const emit = defineEmits<{ submit: [SubmitInput] }>()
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
const ratioOptions = [['16:9', '16:9'], ['9:16', '9:16']] as const
const ingredients = ref<Ingredient[]>([])
const picking = ref(false)
const picker = useTemplateRef('picker')
const pickerId = useId()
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
    return { index, label: character?.name ?? '?', assetId: character?.portraitAssetId ?? character?.bodyAssetId }
  }
  const asset = repo.getAsset(refId)
  return { index, label: asset?.path.split('/').pop() ?? '?', assetId: asset?.id }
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
}

defineExpose({
  setIngredients: (v: Ingredient[]) => { ingredients.value = v },
  setText: (v: string) => { text.value = v; edited.value = null },
})
</script>

<template>
  <div class="composer">
    <div :id="pickerId" ref="picker" class="ingredient-popover" popover="auto" @toggle="onPickerToggle">
      <IngredientPicker v-if="picking" :model-value="ingredients" v-bind="libraryItems" @update:model-value="updateIngredients" />
    </div>
    <div class="compose-main">
      <UiButton data-test="plus" variant="icon" title="Ajouter des ingrédients" aria-label="Ajouter des ingrédients" :aria-expanded="picking" :aria-controls="pickerId" @click="togglePicker">
        <UiIcon name="plus" />
      </UiButton>
      <div v-if="chips.length" class="chips" aria-label="Ingrédients sélectionnés">
        <span v-for="chip in chips" :key="chip.index" class="ingredient-chip">
          <MediaCard class="chip-thumb" :asset-id="chip.assetId" mode="chip" />
          <span class="chip-label" :title="chip.label">{{ chip.label }}</span>
          <UiButton variant="icon" class="chip-remove" :aria-label="`Retirer ${chip.label}`" @click="ingredients.splice(chip.index, 1)"><UiIcon name="close" /></UiButton>
        </span>
      </div>
      <textarea v-model="text" data-test="text" class="prompt-text" rows="2" aria-label="Prompt" placeholder="Décrivez ce que vous voulez générer…" @input="edited = null" />
    </div>
    <div class="composer-tools">
      <div class="settings">
        <UiSegmented v-model="kind" :options="kindOptions" label="Type de média" data-test="kind" />
        <UiSegmented v-model="ratio" :options="ratioOptions" label="Ratio" data-test="ratio" />
        <label v-if="kind === 'video'" class="duration" title="Durée demandée à Gemini">
          <UiIcon name="clock" />
          <select v-model="duration" data-test="duration" aria-label="Durée vidéo souhaitée">
            <option value="">Auto</option><option :value="4">4 s</option><option :value="6">6 s</option><option :value="8">8 s</option>
          </select>
        </label>
      </div>
      <UiButton data-test="generate" variant="primary" class="generate" title="Générer" aria-label="Générer" :disabled="!canGenerate" @click="generate">
        <UiIcon name="arrowUp" /><span class="sr-only">Générer</span>
      </UiButton>
    </div>
    <details class="final-prompt">
      <summary>Prompt final envoyé à Gemini</summary>
      <UiBadge v-if="preview.error" tone="danger">{{ preview.error }}</UiBadge>
      <textarea v-model="finalPrompt" data-test="final-prompt" rows="4" aria-label="Prompt final envoyé à Gemini" />
    </details>
  </div>
</template>

<style scoped>
.composer { anchor-name: --composer; position: relative; display: grid; gap: .35rem; padding: .6rem .7rem; border: 1px solid var(--color-outline); border-radius: 24px; background: var(--color-surface); box-shadow: 0 14px 45px #0009; }
.compose-main { display: flex; align-items: start; flex-wrap: wrap; gap: .4rem; }
.compose-main > button { background: var(--color-raised); border: 1px solid var(--color-outline); border-radius: 50%; margin-top: .15rem; }
.prompt-text { flex: 1 1 12rem; resize: vertical; background: transparent; border-color: transparent; min-height: 2.8rem; max-height: 21dvh; }
.chips { display: flex; flex-wrap: wrap; align-items: center; gap: .3rem; max-height: 4.75rem; overflow: auto; }
.ingredient-chip { display: inline-flex; align-items: center; gap: .35rem; padding: .14rem .2rem; border: 1px solid var(--color-outline); background: var(--color-raised); border-radius: 999px; font-size: .75rem; }
.chip-thumb { width: 22px; }
.chip-label { max-width: 8rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chip-remove { width: 24px; min-height: 24px; padding: 0; border-radius: 50%; }
.chip-remove svg { width: 14px; height: 14px; }
.composer-tools { display: flex; align-items: center; justify-content: space-between; gap: .4rem; }
.settings { display: flex; align-items: center; flex-wrap: wrap; gap: .3rem; }
.duration { display: flex; align-items: center; gap: .25rem; padding: 0 .35rem; background: var(--color-canvas); color: var(--color-subtle); border: 1px solid var(--color-outline); border-radius: var(--radius-control); font-size: .8125rem; }
.duration svg { width: 14px; }
.duration select { width: auto; padding: .4rem .15rem; background: transparent; border-color: transparent; }
.generate { min-height: 41px; width: 41px; flex: none; padding: 0; border-radius: 50%; }
.final-prompt { color: var(--color-subtle); font-size: .75rem; }
.final-prompt summary { cursor: pointer; width: fit-content; padding: .25rem; }
.final-prompt textarea { margin-top: .25rem; color: var(--color-ink); max-height: 22dvh; }
.ingredient-popover { position: fixed; position-anchor: --composer; inset: auto; bottom: anchor(top); left: anchor(left); width: anchor-size(width); margin: 0 0 .5rem; padding: 0; background: transparent; color: var(--color-ink); overflow: visible; }
@media (max-width: 550px) { .composer { border-radius: 18px; } .chips { order: 1; flex-basis: 100%; } }
</style>
