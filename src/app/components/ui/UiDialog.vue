<script setup lang="ts">
import { onBeforeUnmount, onMounted, useId, useTemplateRef } from 'vue'

defineProps<{ title: string }>()
const emit = defineEmits<{ close: [] }>()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const titleId = useId()

onMounted(() => {
  const element = dialog.value!
  if (element.isConnected && element.showModal) element.showModal()
  else element.setAttribute('open', '')
})

onBeforeUnmount(() => dialog.value?.close?.())
</script>

<template>
  <dialog ref="dialog" class="modal" role="dialog" aria-modal="true" :aria-labelledby="titleId" @cancel.prevent="emit('close')" @click.self="emit('close')">
    <div class="modal-content">
      <h2 :id="titleId">{{ title }}</h2>
      <slot />
    </div>
  </dialog>
</template>

<style scoped>
.modal { position: fixed; inset: 0; margin: auto; padding: 0; width: min(30rem, calc(100% - 2rem)); max-height: calc(100dvh - 2rem); overflow: auto; color: var(--color-ink); background: var(--color-raised); border: 0; border-radius: var(--radius-panel); box-shadow: 0 24px 72px #000a; animation: pop 180ms ease; }
.modal::backdrop { background: #0009; -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); }
.modal-content { display: grid; gap: .8rem; padding: 1.25rem; }
.modal-content h2 { margin: 0; }
@keyframes pop { from { opacity: 0; transform: translateY(6px); } }
</style>
