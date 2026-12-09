<script setup lang="ts">
import { ref } from 'vue'
import type { Asset, VideoRatio } from '../../storage/types'
import { ensureVideoDuration } from '../services/video-duration'
import { useWorkspace } from '../stores/workspace'
import UiButton from './ui/UiButton.vue'
import UiDialog from './ui/UiDialog.vue'
import UiInput from './ui/UiInput.vue'

const props = defineProps<{ asset: Asset; ratio: VideoRatio }>()
const emit = defineEmits<{ close: []; added: [string] }>()
const repo = useWorkspace().repos!
const items = repo.editing.listMontages(props.asset.projectId)
const choice = ref(items[0]?.id ?? '')
const name = ref('')
const error = ref('')
const busy = ref(false)

async function add() {
  if (busy.value || (!choice.value && !name.value.trim())) return
  error.value = ''
  busy.value = true
  const id = choice.value
  try {
    await ensureVideoDuration(repo, props.asset.id)
    if (id) {
      repo.editing.addClip(id, props.asset.id)
      emit('added', id)
    } else {
      const created = repo.editing.createMontage(props.asset.projectId, name.value, props.ratio, null, [props.asset.id])
      emit('added', created)
    }
  } catch (e) { error.value = (e as Error).message } finally { busy.value = false }
}
</script>

<template>
  <UiDialog title="Ajouter à un montage" @close="emit('close')">
    <label class="detail-field">Montage
      <select v-model="choice">
        <option v-for="item in items" :key="item.id" :value="item.id">{{ item.name }}</option>
        <option value="">Nouveau montage</option>
      </select>
    </label>
    <UiInput v-if="!choice" v-model="name" aria-label="Nom du montage" placeholder="Nom du montage" @keydown.enter="add" />
    <p v-if="error" class="detail-error" role="alert">{{ error }}</p>
    <div class="row justify-end">
      <UiButton @click="emit('close')">Annuler</UiButton>
      <UiButton variant="primary" :disabled="busy || (!choice && !name.trim())" @click="add">Ajouter</UiButton>
    </div>
  </UiDialog>
</template>
