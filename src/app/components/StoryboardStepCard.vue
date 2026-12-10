<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Asset, Generation, StepDraft, StepIngredient, StoryboardStep } from '../../storage/types'
import { prepareStep, stepNeedsReview } from '../services/storyboards'
import { useWorkspace } from '../stores/workspace'
import type { PickerIngredient } from './ingredient-picker-types'
import IngredientPicker from './IngredientPicker.vue'
import MediaCard from './MediaCard.vue'
import VideoLightbox from './VideoLightbox.vue'
import UiBadge from './ui/UiBadge.vue'
import UiButton from './ui/UiButton.vue'
import UiDialog from './ui/UiDialog.vue'
import UiIcon from './ui/UiIcon.vue'

const props = defineProps<{ projectId: string; step: StoryboardStep; steps: StoryboardStep[]; takes: Generation[] }>()
const emit = defineEmits<{
  save: [StepDraft]; move: [-1 | 1]; remove: []; retain: [string]; removeTake: [Generation]; generate: [string | undefined]
}>()
const repo = useWorkspace().repos!
const slot = ref<number | 'new' | null>(null)
const override = ref<string | null>(null)
const preparation = computed(() => {
  // Les prises et les étapes sont des instantanés actualisés par la vue.
  const { step, steps, takes } = props
  void steps; void takes
  try { return { prompt: prepareStep(repo, step.id).finalPrompt, error: null } }
  catch (error) { return { prompt: '', error: (error as Error).message } }
})
const needsReview = computed(() => {
  const { step, steps } = props
  void steps
  return stepNeedsReview(repo, step)
})
const pickerType = computed(() => typeof slot.value === 'number' ? props.step.ingredients[slot.value]?.type : undefined)
const characters = computed(() => !pickerType.value || pickerType.value === 'character' ? repo.listCharacters(props.projectId) : [])
const assets = computed(() => repo.listAssets(props.projectId).filter(asset => !pickerType.value || pickerType.value === asset.type))
const sources = computed(() => !pickerType.value || pickerType.value === 'step' ? props.steps.filter(step => step.position < props.step.position)
  .map(step => ({ id: step.id, label: `${step.position}. ${step.name}`, assetId: repo.editing.retainedAsset(step)?.id })) : undefined)
const playing = ref<{ assetId: string; label: string } | null>(null)
const working = computed(() => props.takes.some(take => take.status === 'en_cours' || take.status === 'en_attente'))

function save(changes: Partial<StepDraft>) {
  override.value = null
  emit('save', { ...props.step, ...changes })
}
function field(event: Event, name: 'name' | 'prompt' | 'duration') {
  const input = event.target as HTMLInputElement
  if (name === 'duration') save({ duration: input.value ? input.valueAsNumber : null })
  else save({ [name]: input.value })
}
function labelOf(item: StepIngredient) {
  if (!item.refId) return { name: 'À compléter', assetId: null }
  if (item.type === 'step') {
    const source = props.steps.find(step => step.id === item.refId)
    return { name: source ? `V@ ${source.position}. ${source.name}` : 'À compléter', assetId: source ? repo.editing.retainedAsset(source)?.id : null }
  }
  if (item.type === 'character') {
    const c = repo.getCharacter(item.refId)
    return { name: c ? `P@ ${c.name}` : 'À compléter', assetId: c?.portraitAssetId ?? c?.bodyAssetId }
  }
  const asset = repo.getAsset(item.refId)
  return { name: asset ? `${item.type === 'image' ? 'IM' : 'VM'}@ ${asset.path.split('/').pop()}` : 'À compléter', assetId: asset?.id }
}
function choose(picked: PickerIngredient, asset?: Asset) {
  if (slot.value === null) return
  const type = picked.type === 'asset' ? asset?.type : picked.type
  if (!type) return
  const ingredients = [...props.step.ingredients]
  const item: StepIngredient = { type, refId: picked.refId }
  if (slot.value === 'new') {
    if (ingredients.length >= 10) return
    ingredients.push(item)
  } else ingredients[slot.value] = item
  slot.value = null
  save({ ingredients })
}
</script>

<template>
  <article class="step-card" :aria-label="`Étape ${step.position}`">
    <header class="row justify-between flex-wrap">
      <div class="row">
        <span class="step-number">{{ step.position }}</span>
        <h3>{{ step.name }}</h3>
        <UiBadge v-if="needsReview" tone="warning">À revoir</UiBadge>
      </div>
      <div class="row">
        <UiButton variant="icon" aria-label="Monter l’étape" :disabled="step.position === 1" @click="emit('move', -1)"><UiIcon name="arrowUp" /></UiButton>
        <UiButton variant="icon" aria-label="Descendre l’étape" :disabled="step.position === steps.length" @click="emit('move', 1)"><UiIcon name="arrowDown" /></UiButton>
        <UiButton variant="danger" @click="emit('remove')">Supprimer</UiButton>
      </div>
    </header>
    <div class="step-fields">
      <label class="detail-field">Nom <input :value="step.name" @change="field($event, 'name')" /></label>
      <label class="detail-field">Durée souhaitée (secondes) <input :value="step.duration" type="number" min="1" step="1" @change="field($event, 'duration')" /></label>
    </div>
    <label class="detail-field">Prompt
      <textarea :value="step.prompt" rows="3" @change="field($event, 'prompt')" />
    </label>
    <div class="row flex-wrap ingredients">
      <UiButton variant="icon" :disabled="step.ingredients.length >= 10" aria-label="Ajouter un ingrédient à l’étape" @click="slot = 'new'"><UiIcon name="plus" /></UiButton>
      <span v-for="(item, index) in step.ingredients" :key="index" class="step-chip">
        <MediaCard :asset-id="labelOf(item).assetId" mode="chip" />
        <button class="chip-name" type="button" :title="labelOf(item).name" @click="slot = index">{{ labelOf(item).name }}</button>
        <UiButton variant="icon" :aria-label="`Retirer l’ingrédient ${index + 1}`" @click="save({ ingredients: step.ingredients.filter((_, n) => n !== index) })"><UiIcon name="close" /></UiButton>
      </span>
      <span class="muted">{{ step.ingredients.length }}/10 ingrédients</span>
    </div>
    <details>
      <summary>Prompt final envoyé à Gemini</summary>
      <textarea :value="override ?? preparation.prompt" aria-label="Prompt final envoyé à Gemini" rows="4" @input="override = ($event.target as HTMLTextAreaElement).value" />
    </details>
    <section v-if="takes.length" aria-label="Prises de l’étape">
      <h3>Prises</h3>
      <div class="takes">
        <div v-for="(take, index) in takes" :key="take.id" class="take" :class="{ retained: step.retainedGenerationId === take.id }" data-test="take">
          <div class="take-frame">
            <button type="button" class="take-play" data-test="take-play" :disabled="!(take.assetId && take.status === 'terminée')" :aria-label="`Lire la prise ${takes.length - index}`"
              @click="take.assetId && (playing = { assetId: take.assetId, label: `${step.name} — prise ${takes.length - index}` })">
              <MediaCard :asset-id="take.assetId" :status="take.status === 'terminée' ? undefined : take.status" :ratio="take.settings.ratio" type="video" :label="`Prise ${takes.length - index}`" mode="compact" />
            </button>
            <button v-if="take.assetId && take.status === 'terminée'" type="button" class="retain" data-test="take-retain" :aria-pressed="step.retainedGenerationId === take.id"
              :aria-label="step.retainedGenerationId === take.id ? `Prise ${takes.length - index} retenue` : `Retenir la prise ${takes.length - index}`"
              :title="step.retainedGenerationId === take.id ? 'Prise retenue' : 'Retenir cette prise'" @click="emit('retain', take.id)">
              <UiIcon name="check" />
            </button>
            <button v-if="take.status !== 'en_attente' && take.status !== 'en_cours'" type="button" class="take-delete" data-test="take-delete" :aria-label="`Supprimer la prise ${takes.length - index}`" title="Supprimer la prise" @click="emit('removeTake', take)">
              <UiIcon name="trash" />
            </button>
          </div>
          <RouterLink :to="`/p/${projectId}/generation/${take.id}`" class="take-open">Ouvrir la prise</RouterLink>
          <p v-if="take.error" class="detail-error">{{ take.error }}</p>
        </div>
      </div>
    </section>
    <p v-if="preparation.error" class="muted">{{ preparation.error }}</p>
    <UiButton class="generate-step" variant="primary" :disabled="working || !!preparation.error" @click="emit('generate', override ?? undefined)">
      {{ takes.length ? 'Relancer' : 'Générer' }}
    </UiButton>
    <VideoLightbox v-if="playing" :asset-id="playing.assetId" :label="playing.label" @close="playing = null" />
    <UiDialog v-if="slot !== null" title="Ingrédient de l’étape" @close="slot = null">
      <IngredientPicker :characters="characters" :assets="assets" :steps="sources" single @select="choose" />
    </UiDialog>
  </article>
</template>

<style scoped>
.step-card { display: grid; gap: .85rem; min-width: 0; padding: 1rem; border-radius: var(--radius-panel); background: var(--color-surface); overflow-wrap: anywhere; }
.step-card h3 { margin: 0; }
.step-number { display: grid; place-items: center; min-width: 2rem; height: 2rem; border-radius: .65rem; background: var(--color-raised); color: #fff; font-variant-numeric: tabular-nums; }
.step-fields { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,12rem),1fr)); gap: .75rem; }
.step-chip { display: inline-flex; align-items: center; gap: .25rem; max-width: 100%; padding-inline-start: .2rem; border-radius: 999px; background: var(--color-raised); }
.step-chip :deep(.media-card) { width: 24px; flex: none; }
.step-chip :deep(.action) { width: 28px; min-height: 30px; }
.step-chip :deep(.action svg) { width: 14px; }
.chip-name { background: transparent; border: 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: .3rem; font-size: .8125rem; }
.step-card details textarea { margin-top: .45rem; }
.takes { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 11rem), 1fr)); align-items: start; gap: .75rem; margin-top: .5rem; }
.take { min-width: 0; display: grid; align-content: start; gap: .3rem; font-size: .8125rem; }
.take-frame { position: relative; border-radius: 14px; }
.take.retained .take-frame { outline: 2px solid #fff; outline-offset: 2px; }
.take-play { display: block; width: 100%; padding: 0; background: transparent; border-radius: 14px; text-align: start; }
.take-play:hover:not(:disabled) { background: transparent; opacity: .9; }
.take-play:disabled { opacity: 1; cursor: default; }
.retain { position: absolute; top: .55rem; left: 3.1rem; z-index: 2; display: grid; place-items: center; width: 24px; min-height: 24px; padding: 0; border-radius: 50%; background: var(--color-glass); -webkit-backdrop-filter: var(--glass-filter); backdrop-filter: var(--glass-filter); color: #fff; }
.retain:hover:not(:disabled) { background: rgb(80 80 80 / .85); }
.retain[aria-pressed="true"] { background: #fff; color: #000; }
.retain svg { width: 14px; height: 14px; }
.take-delete { position: absolute; top: .55rem; right: .55rem; z-index: 2; display: grid; place-items: center; width: 28px; min-height: 28px; padding: 0; border-radius: 50%; background: var(--color-glass); -webkit-backdrop-filter: var(--glass-filter); backdrop-filter: var(--glass-filter); color: #fff; opacity: 0; transition: opacity 150ms ease; }
.take-delete:hover:not(:disabled) { background: rgb(80 80 80 / .85); color: var(--color-critical); }
.take-delete svg { width: 15px; height: 15px; }
.take:hover .take-delete, .take:focus-within .take-delete { opacity: 1; }
.take-open { color: var(--color-subtle); }
.take-open:hover { color: var(--color-ink); }
.generate-step { justify-self: end; }
</style>
