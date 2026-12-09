<script setup lang="ts">
import { computed } from 'vue'
import type { Generation } from '../../storage/types'
import { useTasks } from '../stores/tasks'

const props = defineProps<{ generations: Generation[] }>()
const tasks = useTasks()
const active = computed(() => props.generations.filter(g => g.status === 'en_cours' || g.status === 'en_attente'))
</script>

<template>
  <div data-test="task-panel" class="panel">
    <div v-if="tasks.paused" class="banner row" style="justify-content: space-between">
      <span>File en pause : quota Gemini atteint. Reprenez quand vous voulez.</span>
      <button data-test="resume" @click="tasks.resume()">Reprendre</button>
    </div>
    <div v-for="g in active" :key="g.id" class="row item">
      <span class="badge" :class="g.status === 'en_cours' ? 'ok' : ''">{{ g.status === 'en_cours' ? 'en cours' : 'en attente' }}</span>
      <span class="grow">{{ g.type === 'video' ? 'Vidéo' : 'Image' }} — {{ g.prompt.slice(0, 60) || '(ingrédients seuls)' }}</span>
      <button :data-test="`cancel-${g.id}`" @click="tasks.cancel(g.id)">Annuler</button>
    </div>
  </div>
</template>

<style scoped>
.panel { display: grid; gap: .4rem; }
.item { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: .4rem .6rem; }
.grow { flex: 1; }
</style>
