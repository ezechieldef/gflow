<script setup lang="ts">
import { computed, ref } from 'vue'
import { useWorkspace } from '../stores/workspace'
import ConfirmDialog from './ConfirmDialog.vue'

const props = defineProps<{ projectId: string }>()
const emit = defineEmits<{ changed: [] }>()
const ws = useWorkspace()
const tick = ref(0)
const items = computed(() => (tick.value, ws.repos!.listTrash(props.projectId)))
const confirming = ref(false)
const KIND = { asset: 'Fichier', character: 'Personnage', scene: 'Scène', generation: 'Génération', project: 'Projet' } as const

async function restore(kind: keyof typeof KIND, id: string) {
  await ws.repos!.restore(kind, id)
  tick.value++
  emit('changed')
}
async function empty() {
  await ws.repos!.emptyTrash()
  confirming.value = false
  tick.value++
  emit('changed')
}
</script>

<template>
  <section>
    <div class="row" style="justify-content: space-between">
      <h2>Corbeille</h2>
      <button data-test="empty" class="danger" :disabled="!items.length" @click="confirming = true">Vider la corbeille</button>
    </div>
    <p v-if="!items.length" class="muted">La corbeille est vide.</p>
    <div v-for="it in items" :key="it.kind + it.id" class="card row" style="justify-content: space-between; margin-bottom: .5rem">
      <span><span class="badge">{{ KIND[it.kind] }}</span> {{ it.name.split('/').pop() }}</span>
      <button :data-test="`restore-${it.id}`" @click="restore(it.kind, it.id)">Restaurer</button>
    </div>
    <ConfirmDialog v-if="confirming" message="Supprimer définitivement tout le contenu de la corbeille ?&#10;Cette action est irréversible." confirm-label="Vider" @confirm="empty" @cancel="confirming = false" />
  </section>
</template>
