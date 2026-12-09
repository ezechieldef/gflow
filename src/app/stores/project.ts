import { ref, watch } from 'vue'
import { probeMedia } from '../../media/probe'
import type { Asset, Character, Generation, Project } from '../../storage/types'
import { useTasks } from './tasks'
import { useWorkspace } from './workspace'

export function useProject(pid: () => string) {
  const ws = useWorkspace()
  const tasks = useTasks()
  const project = ref<Project | null>(null)
  const characters = ref<Character[]>([])
  const generations = ref<Generation[]>([])
  const assets = ref<Asset[]>([])

  function refresh() {
    const r = ws.repos!
    project.value = r.getProject(pid())
    characters.value = r.listCharacters(pid())
    generations.value = r.listGenerations(pid())
    assets.value = r.listAssets(pid())
  }
  refresh()
  watch(() => tasks.version, refresh)
  watch(pid, refresh)

  /** Importe un fichier image/vidéo comme média du projet ; null si le type n'est pas pris en charge. */
  async function importFileAsset(f: File): Promise<Asset | null> {
    const type = f.type.startsWith('image/') ? 'image' : f.type.startsWith('video/') ? 'video' : null
    if (!type) return null
    const bytes = new Uint8Array(await f.arrayBuffer())
    const info = await probeMedia(bytes, f.type)
    const ext = f.name.includes('.') ? f.name.split('.').pop()!.toLowerCase() : f.type.split('/')[1]?.replace(/[^a-z0-9]/gi, '') || (type === 'image' ? 'png' : 'mp4')
    return ws.repos!.addAsset({
      projectId: pid(), type, mime: f.type, origin: 'import', ext,
      width: info.width, height: info.height, duration: info.durationSec,
    }, bytes)
  }

  async function importFiles(files: File[]): Promise<{ added: number; skipped: string[] }> {
    const skipped: string[] = []
    let added = 0
    try {
      for (const f of files) {
        if (await importFileAsset(f)) added++
        else skipped.push(f.name)
      }
    } finally { refresh() }
    return { added, skipped }
  }

  return { project, characters, generations, assets, refresh, importFiles, importFileAsset }
}
