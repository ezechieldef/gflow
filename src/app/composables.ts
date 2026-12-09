import { onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { useWorkspace } from './stores/workspace'

/** URL blob d'un asset (lecture depuis le dossier), révoquée au démontage. */
export function useAssetUrl(assetId: () => string | null | undefined): Ref<string | null> {
  const ws = useWorkspace()
  const url = ref<string | null>(null)
  const revoke = () => { if (url.value) URL.revokeObjectURL(url.value); url.value = null }
  watch(assetId, async (id, _, onCleanup) => {
    if (!id || !ws.repos) return
    const asset = ws.repos.getAsset(id)
    if (!asset) return
    let stale = false
    onCleanup(() => { stale = true; revoke() })
    try {
      const bytes = await ws.repos.readAsset(id)
      if (!stale && bytes) url.value = URL.createObjectURL(new Blob([bytes as BlobPart], { type: asset.mime }))
    } catch { /* média inaccessible */ }
  }, { immediate: true })
  return url
}

/** Commence la lecture lorsque la vignette approche de la zone visible. */
export function useNearViewport(element: Ref<Element | null>, lazy: () => boolean) {
  const visible = ref(false)
  watch([element, lazy], ([target, defer], _, onCleanup) => {
    if (!target || visible.value) return
    if (!defer || typeof IntersectionObserver === 'undefined') {
      visible.value = true
      return
    }
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return
      visible.value = true
      observer.disconnect()
    }, { rootMargin: '160px' })
    observer.observe(target)
    onCleanup(() => observer.disconnect())
  }, { flush: 'post' })
  onBeforeUnmount(() => { visible.value = false })
  return visible
}
