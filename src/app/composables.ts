import { onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { useWorkspace } from './stores/workspace'

/** URL blob d'un asset (lecture depuis le dossier), révoquée au démontage. */
export function useAssetUrl(assetId: () => string | null | undefined): Ref<string | null> {
  const ws = useWorkspace()
  const url = ref<string | null>(null)
  const revoke = () => { if (url.value) URL.revokeObjectURL(url.value); url.value = null }
  watch(assetId, async id => {
    revoke()
    if (!id || !ws.repos) return
    const asset = ws.repos.getAsset(id)
    const bytes = asset ? await ws.repos.readAsset(id) : null
    if (!asset || !bytes) return
    try { url.value = URL.createObjectURL(new Blob([bytes as BlobPart], { type: asset.mime })) } catch { /* environnement sans blob */ }
  }, { immediate: true })
  onBeforeUnmount(revoke)
  return url
}
