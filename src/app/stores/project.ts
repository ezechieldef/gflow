import { ref, watch } from 'vue'
import { probeMedia } from '../../media/probe'
import type { Asset, Character, Generation, Project, Scene } from '../../storage/types'
import { useTasks } from './tasks'
import { useWorkspace } from './workspace'

export function useProject(pid: () => string) {
  const ws = useWorkspace()
  const tasks = useTasks()
  const project = ref<Project | null>(null)
  const characters = ref<Character[]>([])
  const scenes = ref<Scene[]>([])
  const generations = ref<Generation[]>([])
  const assets = ref<Asset[]>([])

  function refresh() {
    const r = ws.repos!
    project.value = r.getProject(pid())
    characters.value = r.listCharacters(pid())
    scenes.value = r.listScenes(pid())
    generations.value = r.listGenerations(pid())
    assets.value = r.listAssets(pid())
  }
  refresh()
  watch(() => tasks.version, refresh)
  watch(pid, refresh)

  async function importFiles(files: File[]): Promise<{ added: number; skipped: string[] }> {
    const skipped: string[] = []
    let added = 0
    for (const f of files) {
      const type = f.type.startsWith('image/') ? 'image' : f.type.startsWith('video/') ? 'video' : null
      if (!type) { skipped.push(f.name); continue }
      const bytes = new Uint8Array(await f.arrayBuffer())
      const info = await probeMedia(bytes, f.type)
      const ext = f.name.includes('.') ? f.name.split('.').pop()!.toLowerCase() : type === 'image' ? 'png' : 'mp4'
      await ws.repos!.addAsset({
        projectId: pid(), type, mime: f.type, origin: 'import', ext,
        width: info.width, height: info.height, duration: info.durationSec,
      }, bytes)
      added++
    }
    refresh()
    return { added, skipped }
  }

  return { project, characters, scenes, generations, assets, refresh, importFiles }
}
