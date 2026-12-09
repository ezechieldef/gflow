<script setup lang="ts">
import { ref } from 'vue'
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
  <div class="overlay" role="dialog" aria-modal="true">
    <div class="card box">
      <h2>Nouvelle scène</h2>
      <input v-model="name" data-test="scene-name" placeholder="Nom" />
      <textarea v-model="description" data-test="scene-desc" placeholder="Description (ambiance, lieu, lumière…)" />
      <select v-model="assetId" data-test="scene-asset">
        <option value="">— sans média —</option>
        <option v-for="a in proj.assets.value" :key="a.id" :value="a.id">{{ a.type === 'video' ? '🎞' : '🖼' }} {{ a.path.split('/').pop() }}</option>
      </select>
      <p v-if="error" data-test="error" class="badge err">{{ error }}</p>
      <div class="row" style="justify-content: flex-end">
        <button @click="emit('close')">Annuler</button>
        <button data-test="scene-create" class="primary" @click="create">Créer</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.overlay { position: fixed; inset: 0; background: #000a; display: grid; place-items: center; z-index: 40; }
.box { width: 460px; display: grid; gap: .7rem; }
</style>
