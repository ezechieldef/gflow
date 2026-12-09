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
.task-stack { display: grid; gap: .4rem; justify-items: center; max-height: min(24dvh, 12rem); overflow: auto; width: 100%; }
.task-stack.empty { display: none; }
.task-toast { display: flex; align-items: center; gap: .55rem; min-width: 0; max-width: min(100%, 34rem); padding: .3rem .4rem .3rem .8rem; border-radius: 9999px; font-size: .8125rem; background: var(--color-glass); -webkit-backdrop-filter: var(--glass-filter); backdrop-filter: var(--glass-filter); box-shadow: inset 0 0 0 1px var(--color-hairline); animation: toast-in 180ms ease; }
.task-toast svg { flex: none; width: 16px; color: var(--color-subtle); }
.task-toast.quota { color: var(--color-warning); }
.task-toast button { min-height: 28px; padding: .15rem .6rem; border-radius: 9999px; font-size: .75rem; }
.task-toast :is(button[data-test^="cancel-"]) { opacity: 0; }
.task-toast:hover button, .task-toast:focus-within button { opacity: 1; }
.task-title { flex: 1 1 7rem; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
@keyframes toast-in { from { opacity: 0; transform: translateY(6px); } }
</style>
