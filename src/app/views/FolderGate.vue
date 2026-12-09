<script setup lang="ts">
import { useWorkspace } from '../stores/workspace'
const ws = useWorkspace()
</script>

<template>
  <div class="page" style="text-align: center; padding-top: 18vh">
    <h1>Atelier</h1>
    <p v-if="ws.status === 'loading'" class="muted">Ouverture…</p>
    <template v-else-if="ws.status === 'no-folder'">
      <p class="muted">Vos projets, personnages et médias sont stockés dans un dossier de votre choix.</p>
      <button class="primary" @click="ws.chooseFolder()">Choisir le dossier de l’Atelier</button>
    </template>
    <template v-else-if="ws.status === 'need-permission'">
      <p class="muted">Chrome demande de confirmer l’accès au dossier « {{ ws.folderName }} ».</p>
      <button class="primary" @click="ws.reauthorize()">Autoriser l’accès au dossier</button>
      <p><button @click="ws.chooseFolder()">Choisir un autre dossier</button></p>
    </template>
    <template v-else-if="ws.status === 'error'">
      <p class="badge err">Erreur</p>
      <p>{{ ws.error }}</p>
      <button @click="ws.reauthorize()">Réessayer</button>
      <button @click="ws.chooseFolder()">Choisir un autre dossier</button>
    </template>
  </div>
</template>
