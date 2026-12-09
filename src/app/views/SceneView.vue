<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import AssetThumb from '../components/AssetThumb.vue'
import { useWorkspace } from '../stores/workspace'

const route = useRoute()
const ws = useWorkspace()
const pid = computed(() => String(route.params.pid))
const sid = computed(() => String(route.params.sid))
const tick = ref(0)
const scene = computed(() => (tick.value, ws.repos!.getScene(sid.value)))
const name = ref(scene.value?.name ?? '')
const description = ref(scene.value?.description ?? '')

function saveName() {
  if (!name.value.trim()) { name.value = scene.value?.name ?? ''; return }
  ws.repos!.updateScene(sid.value, { name: name.value.trim() })
  tick.value++
}
function saveDescription() { ws.repos!.updateScene(sid.value, { description: description.value }); tick.value++ }
</script>

<template>
  <div v-if="scene" class="page">
    <router-link :to="`/p/${pid}/scenes`" class="muted">← Scènes</router-link>
    <div class="card" style="display: grid; gap: .7rem; margin-top: 1rem">
      <input v-model="name" data-test="scene-name" @blur="saveName" />
      <div style="max-width: 480px"><AssetThumb :asset-id="scene.assetId" /></div>
      <textarea v-model="description" data-test="scene-desc" rows="4" placeholder="Description de la scène" @blur="saveDescription" />
    </div>
  </div>
  <div v-else class="page"><p class="muted">Scène introuvable.</p></div>
</template>
