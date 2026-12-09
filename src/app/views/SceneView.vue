<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import AppShell from '../components/AppShell.vue'
import MediaCard from '../components/MediaCard.vue'
import UiInput from '../components/ui/UiInput.vue'
import { useWorkspace } from '../stores/workspace'

const route = useRoute()
const ws = useWorkspace()
const pid = computed(() => String(route.params.pid))
const project = computed(() => ws.repos!.getProject(pid.value))
const sid = computed(() => String(route.params.sid))
const tick = ref(0)
const scene = computed(() => (tick.value, ws.repos!.getScene(sid.value)))
const name = ref(scene.value?.name ?? '')
const description = ref(scene.value?.description ?? '')
watch(sid, () => {
  name.value = scene.value?.name ?? ''
  description.value = scene.value?.description ?? ''
})

function saveName() {
  if (!name.value.trim()) { name.value = scene.value?.name ?? ''; return }
  ws.repos!.updateScene(sid.value, { name: name.value.trim() })
  tick.value++
}
function saveDescription() { ws.repos!.updateScene(sid.value, { description: description.value }); tick.value++ }
</script>

<template>
  <AppShell :project-id="pid" :name="project?.name ?? ''" section="scenes">
    <main class="detail-page">
      <router-link :to="`/p/${pid}/scenes`" class="detail-back">← Scènes</router-link>
      <div v-if="scene" class="detail-columns">
        <section class="detail-preview" aria-label="Média de la scène">
          <MediaCard :asset-id="scene.assetId" :label="scene.name" placeholder="scene" mode="viewer" />
        </section>
        <section class="detail-panel">
          <h2>Scène</h2>
          <label class="detail-field">Nom
            <UiInput v-model="name" data-test="scene-name" @blur="saveName" />
          </label>
          <label class="detail-field">Description
            <textarea v-model="description" data-test="scene-desc" rows="4" placeholder="Description de la scène" @blur="saveDescription" />
          </label>
        </section>
      </div>
      <p v-else class="muted">Scène introuvable.</p>
    </main>
  </AppShell>
</template>
