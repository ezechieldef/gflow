<script setup lang="ts">
import { computed, ref } from 'vue'
import { useWorkspace } from '../stores/workspace'
import UiBadge from './ui/UiBadge.vue'
import UiButton from './ui/UiButton.vue'
import UiIcon from './ui/UiIcon.vue'
import ConfirmDialog from './ConfirmDialog.vue'
import MediaCard from './MediaCard.vue'

const props = defineProps<{ projectId: string }>()
const emit = defineEmits<{ changed: [] }>()
const ws = useWorkspace()
const tick = ref(0)
const items = computed(() => (tick.value, ws.repos!.listTrash(props.projectId)))
const confirming = ref(false)
const KIND = { asset: 'Fichier', character: 'Personnage', storyboard: 'Storyboard', montage: 'Montage', generation: 'Génération', project: 'Projet' } as const

function thumbOf(kind: string, id: string): string | null {
  if (kind === 'asset') return id
  if (kind === 'character') { const c = ws.repos!.getCharacter(id); return c?.portraitAssetId ?? c?.bodyAssetId ?? null }
  return null
}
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
  <section class="trash">
    <div class="row justify-between flex-wrap mb-3">
      <h2>Corbeille</h2>
      <UiButton data-test="empty" variant="danger" :disabled="!items.length" @click="confirming = true">Vider la corbeille</UiButton>
    </div>
    <p v-if="!items.length" class="trash-empty muted"><UiIcon name="trash" /> La corbeille est vide.</p>
    <div v-for="it in items" :key="it.kind + it.id" class="trash-entry">
      <span class="trash-thumb"><MediaCard v-if="thumbOf(it.kind, it.id)" :asset-id="thumbOf(it.kind, it.id)" mode="chip" /></span>
      <span class="trash-name"><UiBadge>{{ KIND[it.kind] }}</UiBadge> {{ it.name.split('/').pop() }}</span>
      <UiButton :data-test="`restore-${it.id}`" @click="restore(it.kind, it.id)">Restaurer</UiButton>
    </div>
    <ConfirmDialog v-if="confirming" message="Supprimer définitivement tout le contenu de la corbeille ?&#10;Cette action est irréversible." confirm-label="Vider" @confirm="empty" @cancel="confirming = false" />
  </section>
</template>

<style scoped>
.trash { max-width: 56rem; }
.trash-entry, .trash-empty { border-radius: var(--radius-panel); padding: .75rem 1rem; margin-bottom: .6rem; }
.trash-entry { display: flex; align-items: center; gap: .9rem; background: var(--color-surface); overflow-wrap: anywhere; }
.trash-thumb { flex: none; width: 48px; height: 48px; border-radius: 10px; overflow: hidden; background: var(--color-raised); }
.trash-thumb :deep(.media-card) { height: 100%; }
.trash-name { flex: 1; min-width: 0; display: flex; align-items: center; gap: .6rem; flex-wrap: wrap; }
.trash-empty { display: flex; align-items: center; gap: .65rem; min-height: 70px; }
</style>
