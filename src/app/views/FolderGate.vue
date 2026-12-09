<script setup lang="ts">
import UiBadge from '../components/ui/UiBadge.vue'
import UiButton from '../components/ui/UiButton.vue'
import UiIcon from '../components/ui/UiIcon.vue'
import { useWorkspace } from '../stores/workspace'
const ws = useWorkspace()
</script>

<template>
  <main class="welcome">
    <div class="welcome-panel">
      <span class="welcome-mark"><UiIcon name="atelier" /></span>
      <h1>Atelier</h1>
      <p v-if="ws.status === 'loading'" class="muted" role="status">Ouverture…</p>
      <template v-else-if="ws.status === 'no-folder'">
        <p class="muted">Vos projets, personnages et médias sont stockés dans un dossier de votre choix.</p>
        <UiButton variant="primary" @click="ws.chooseFolder()"><UiIcon name="folder" /> Choisir le dossier de l’Atelier</UiButton>
      </template>
      <template v-else-if="ws.status === 'need-permission'">
        <p class="muted">Chrome demande de confirmer l’accès au dossier « {{ ws.folderName }} ».</p>
        <UiButton variant="primary" @click="ws.reauthorize()">Autoriser l’accès au dossier</UiButton>
        <UiButton variant="ghost" @click="ws.chooseFolder()">Choisir un autre dossier</UiButton>
      </template>
      <template v-else-if="ws.status === 'error'">
        <UiBadge tone="danger">Erreur</UiBadge>
        <p role="alert">{{ ws.error }}</p>
        <UiButton @click="ws.reauthorize()">Réessayer</UiButton>
        <UiButton variant="ghost" @click="ws.chooseFolder()">Choisir un autre dossier</UiButton>
      </template>
    </div>
  </main>
</template>

<style scoped>
.welcome { min-height: 100dvh; display: grid; place-items: center; padding: 1rem; background: radial-gradient(ellipse 40rem 30rem at 50% 22%, #201b2e, var(--color-canvas) 75%); }
.welcome-panel { width: min(100%, 29rem); display: grid; justify-items: center; gap: 1rem; padding: clamp(1rem, 6vw, 3rem); text-align: center; background: var(--color-surface); border: 1px solid var(--color-outline); border-radius: var(--radius-panel); }
.welcome-mark { display: grid; place-items: center; width: 57px; height: 57px; border-radius: 17px; background: var(--color-violet-solid); }
.welcome-mark svg { width: 29px; height: 29px; }
.welcome-panel h1 { margin: 0; }
</style>
