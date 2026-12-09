<script setup lang="ts">
import { ref } from 'vue'
import { useWorkspace } from '../stores/workspace'
import UiButton from './ui/UiButton.vue'
import UiDialog from './ui/UiDialog.vue'

const emit = defineEmits<{ close: [] }>()
const repo = useWorkspace().repos!
const temporaryChat = ref(repo.temporaryChat)
function toggle(on: boolean) { temporaryChat.value = on; repo.temporaryChat = on }
</script>

<template>
  <UiDialog title="Réglages" @close="emit('close')">
    <label class="setting">
      <input type="checkbox" role="switch" data-test="temporary-chat" :checked="temporaryChat" @change="toggle(($event.target as HTMLInputElement).checked)" />
      <span>
        <strong>Discussion temporaire Gemini</strong>
        <span class="muted">Chaque génération s’ouvre en « Discussion temporaire » : elle n’encombre pas votre historique Gemini. Décochez pour conserver les discussions.</span>
      </span>
    </label>
    <div class="row justify-end"><UiButton variant="primary" @click="emit('close')">Fermer</UiButton></div>
  </UiDialog>
</template>

<style scoped>
.setting { display: flex; align-items: flex-start; gap: .8rem; }
.setting input { width: 20px; height: 20px; flex: none; margin-top: .15rem; accent-color: #fff; }
.setting > span { display: grid; gap: .25rem; }
</style>
