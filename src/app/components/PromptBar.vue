<script setup lang="ts">
import { computed, ref } from 'vue'
import { buildPrompt } from '../../prompt/build-prompt'
import type { Ingredient, MediaKind, Ratio } from '../../storage/types'
import { resolveIngredients } from '../services/ingredients'
import type { SubmitInput } from '../services/generation-service'
import { useProject } from '../stores/project'
import { useWorkspace } from '../stores/workspace'
import IngredientPicker from './IngredientPicker.vue'

const props = defineProps<{ projectId: string }>()
const emit = defineEmits<{ submit: [SubmitInput] }>()
const ws = useWorkspace()
const proj = useProject(() => props.projectId)

const text = ref('')
const kind = ref<MediaKind>('image')
const ratio = ref<Ratio>('16:9')
const ingredients = ref<Ingredient[]>([])
const picking = ref(false)
const edited = ref<string | null>(null)

const preview = computed(() => {
  try {
    const items = resolveIngredients(ws.repos!, ingredients.value)
    return { text: buildPrompt({ text: text.value, kind: kind.value, ratio: ratio.value, ingredients: items }).finalPrompt, error: null }
  } catch (e) {
    return { text: '', error: (e as Error).message }
  }
})
const finalPrompt = computed({
  get: () => edited.value ?? preview.value.text,
  set: v => { edited.value = v },
})
const canGenerate = computed(() => !!(text.value.trim() || ingredients.value.length))

function labelOf(i: Ingredient): string {
  const r = ws.repos!
  if (i.type === 'character') return r.getCharacter(i.refId)?.name ?? '?'
  if (i.type === 'scene') return r.getScene(i.refId)?.name ?? '?'
  return r.getAsset(i.refId)?.path.split('/').pop() ?? '?'
}

function generate() {
  if (!canGenerate.value) return
  emit('submit', {
    projectId: props.projectId, text: text.value, kind: kind.value, ratio: ratio.value,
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
  <div class="bar card">
    <IngredientPicker v-if="picking" v-model="ingredients" :characters="proj.characters.value" :scenes="proj.scenes.value" :assets="proj.assets.value" />
    <div class="row chips" v-if="ingredients.length">
      <span v-for="i in ingredients" :key="i.type + i.refId" class="badge">{{ labelOf(i) }}</span>
    </div>
    <div class="row">
      <button data-test="plus" title="Ajouter des ingrédients" @click="picking = !picking">+</button>
      <textarea v-model="text" data-test="text" rows="2" placeholder="Décrivez ce que vous voulez générer…" @input="edited = null" />
    </div>
    <details>
      <summary class="muted">Prompt final envoyé à Gemini</summary>
      <p v-if="preview.error" class="badge err">{{ preview.error }}</p>
      <textarea v-model="finalPrompt" data-test="final-prompt" rows="6" />
    </details>
    <div class="row" style="justify-content: space-between">
      <span class="row">
        <select v-model="kind" data-test="kind" style="width: auto"><option value="image">Image</option><option value="video">Vidéo</option></select>
        <select v-model="ratio" data-test="ratio" style="width: auto"><option value="16:9">16:9</option><option value="9:16">9:16</option></select>
      </span>
      <button data-test="generate" class="primary" :disabled="!canGenerate" @click="generate">Générer</button>
    </div>
  </div>
</template>

<style scoped>
.bar { display: grid; gap: .6rem; }
.chips { flex-wrap: wrap; }
</style>
