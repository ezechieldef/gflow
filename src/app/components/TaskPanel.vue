<script setup lang="ts">
import { computed } from 'vue'
import type { Generation } from '../../storage/types'
import { mediaLabel } from '../format'
import { useTasks } from '../stores/tasks'
import UiBadge from './ui/UiBadge.vue'
import UiButton from './ui/UiButton.vue'
import UiIcon from './ui/UiIcon.vue'

const props = defineProps<{ generations: Generation[] }>()
const tasks = useTasks()
const active = computed(() => props.generations.filter(g => g.status === 'en_cours' || g.status === 'en_attente'))
</script>

<template>
  <div data-test="task-panel" class="task-stack" :class="{ empty: !tasks.paused && !active.length }" aria-label="File de génération">
    <div v-if="tasks.paused" class="task-toast quota" role="status">
      <span>File en pause : quota Gemini atteint. Reprenez quand vous voulez.</span>
      <UiButton data-test="resume" @click="tasks.resume()">Reprendre</UiButton>
    </div>
    <div v-for="g in active" :key="g.id" class="task-toast">
      <UiIcon :name="g.type" />
      <span class="task-title" :title="g.prompt">{{ mediaLabel(g.type) }} — {{ g.prompt || '(ingrédients seuls)' }}</span>
      <UiBadge :tone="g.status === 'en_cours' ? 'success' : 'neutral'">{{ g.status === 'en_cours' ? 'en cours' : 'en attente' }}</UiBadge>
      <UiButton :data-test="`cancel-${g.id}`" variant="ghost" @click="tasks.cancel(g.id)">Annuler</UiButton>
    </div>
  </div>
</template>

<style scoped>
.task-stack { display: grid; gap: .35rem; justify-items: end; max-height: min(20dvh, 10rem); overflow: auto; }
.task-stack.empty { display: none; }
.task-toast { display: flex; align-items: center; flex-wrap: wrap; gap: .35rem; min-width: 0; max-width: 100%; background: var(--color-surface); border: 1px solid var(--color-outline); border-radius: 16px; padding: .22rem .5rem; font-size: .75rem; }
.task-toast svg { flex: none; width: 16px; color: var(--color-violet); }
.task-toast.quota { color: var(--color-warning); }
.task-toast button { min-height: 27px; padding: .18rem .4rem; }
.task-title { flex: 1 1 7rem; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
