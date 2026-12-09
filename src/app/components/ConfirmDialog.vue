<script setup lang="ts">
import UiButton from './ui/UiButton.vue'
import UiDialog from './ui/UiDialog.vue'

defineProps<{ message: string; confirmLabel?: string }>()
defineEmits<{ confirm: []; cancel: [] }>()
</script>

<template>
  <UiDialog :title="confirmLabel ?? 'Confirmer'" @close="$emit('cancel')">
    <p class="whitespace-pre-line">{{ message }}</p>
    <div class="row justify-end">
      <UiButton data-test="confirm-cancel" autofocus @click="$emit('cancel')">Annuler</UiButton>
      <UiButton data-test="confirm-ok" variant="danger" @click="$emit('confirm')">{{ confirmLabel ?? 'Confirmer' }}</UiButton>
    </div>
  </UiDialog>
</template>
