<script setup lang="ts">
import { useAssetUrl } from '../composables'
import { useWorkspace } from '../stores/workspace'

const props = defineProps<{ assetId: string | null | undefined; type?: 'image' | 'video' }>()
const url = useAssetUrl(() => props.assetId)
const ws = useWorkspace()
const kind = () => props.type ?? (props.assetId ? ws.repos?.getAsset(props.assetId)?.type : undefined) ?? 'image'
</script>

<template>
  <div class="thumb">
    <video v-if="url && kind() === 'video'" :src="url" muted preload="metadata" />
    <img v-else-if="url" :src="url" alt="" />
    <span v-else class="muted">{{ assetId ? '…' : 'Aucune image' }}</span>
  </div>
</template>

<style scoped>
.thumb { aspect-ratio: 1; background: var(--panel-2); border-radius: 8px; overflow: hidden; display: grid; place-items: center; }
.thumb img, .thumb video { width: 100%; height: 100%; object-fit: cover; }
</style>
