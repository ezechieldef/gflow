<script setup lang="ts">
import { ref } from 'vue'
import { useWorkspace } from '../stores/workspace'
import UiButton from './ui/UiButton.vue'
import UiDialog from './ui/UiDialog.vue'

const emit = defineEmits<{ close: [] }>()
const repo = useWorkspace().repos!
const temporaryChat = ref(repo.temporaryChat)
const account = ref(repo.geminiAccount)
const ordinals = ['1er', '2e', '3e', '4e', '5e', '6e', '7e', '8e', '9e', '10e']
function setAccount(n: number) { account.value = n; repo.geminiAccount = n }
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
    <label class="field">
      <span><strong>Compte Google pour Gemini</strong>
        <span class="muted">Gemini s’ouvre sur ce compte parmi ceux connectés à Chrome (adresse <code>gemini.google.com/u/{{ account }}/app</code>).</span></span>
      <select data-test="gemini-account" :value="account" aria-label="Compte Google pour Gemini" @change="setAccount(Number(($event.target as HTMLSelectElement).value))">
        <option v-for="(label, n) in ordinals" :key="n" :value="n">{{ label }} compte (u/{{ n }})</option>
      </select>
    </label>
    <div class="row justify-end"><UiButton variant="primary" @click="emit('close')">Fermer</UiButton></div>
  </UiDialog>
</template>

<style scoped>
.field { display: grid; gap: .5rem; }
.field > span { display: grid; gap: .25rem; }
.setting { display: flex; align-items: flex-start; gap: .8rem; }
.setting input { width: 20px; height: 20px; flex: none; margin-top: .15rem; accent-color: #fff; }
.setting > span { display: grid; gap: .25rem; }
</style>
