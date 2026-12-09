<script setup lang="ts">
defineProps<{ message: string; confirmLabel?: string }>()
defineEmits<{ confirm: []; cancel: [] }>()
</script>

<template>
  <div class="overlay" role="dialog" aria-modal="true">
    <div class="card box">
      <p style="white-space: pre-line">{{ message }}</p>
      <div class="row" style="justify-content: flex-end">
        <button data-test="confirm-cancel" @click="$emit('cancel')">Annuler</button>
        <button data-test="confirm-ok" class="danger" @click="$emit('confirm')">{{ confirmLabel ?? 'Confirmer' }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.overlay { position: fixed; inset: 0; background: #000a; display: grid; place-items: center; z-index: 50; }
.box { max-width: 420px; }
</style>
