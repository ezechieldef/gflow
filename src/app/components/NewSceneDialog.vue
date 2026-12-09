<script setup lang="ts">
import { ref } from 'vue'
import UiBadge from './ui/UiBadge.vue'
import UiButton from './ui/UiButton.vue'
import UiDialog from './ui/UiDialog.vue'
import UiInput from './ui/UiInput.vue'
import { useProject } from '../stores/project'
import { useWorkspace } from '../stores/workspace'

const props = defineProps<{ projectId: string }>()
const emit = defineEmits<{ created: [string]; close: [] }>()
const ws = useWorkspace()
const proj = useProject(() => props.projectId)

const name = ref('')
const description = ref('')
const assetId = ref('')
const error = ref<string | null>(null)

function create() {
  if (!name.value.trim()) { error.value = 'Donnez un nom à la scène.'; return }
  const s = ws.repos!.createScene(props.projectId, { name: name.value.trim(), description: description.value.trim(), assetId: assetId.value || null })
  emit('created', s.id)
}
</script>

<template>
  <UiDialog title="Nouvelle scène" @close="emit('close')">
    <UiInput v-model="name" autofocus aria-label="Nom" data-test="scene-name" placeholder="Nom" />
    <textarea v-model="description" data-test="scene-desc" aria-label="Description de la scène" placeholder="Description (ambiance, lieu, lumière…)" />
    <select v-model="assetId" data-test="scene-asset" aria-label="Média de la scène">
      <option value="">— sans média —</option>
      <option v-for="a in proj.assets.value" :key="a.id" :value="a.id">{{ a.type === 'video' ? '🎞' : '🖼' }} {{ a.path.split('/').pop() }}</option>
    </select>
    <UiBadge v-if="error" data-test="error" tone="danger" role="alert">{{ error }}</UiBadge>
    <div class="row justify-end">
      <UiButton @click="emit('close')">Annuler</UiButton>
      <UiButton data-test="scene-create" variant="primary" @click="create">Créer</UiButton>
    </div>
  </UiDialog>
</template>
