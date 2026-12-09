import { defineStore } from 'pinia'
import { markRaw, shallowRef } from 'vue'
import { GenerationService } from '../services/generation-service'
import { selectBridge } from '../sw-bridge'
import { useWorkspace } from './workspace'

export const useTasks = defineStore('tasks', () => {
  const paused = shallowRef(false)
  const version = shallowRef(0) // incrémenté à chaque changement pour rafraîchir les vues
  let service: GenerationService | null = null

  function get(): GenerationService {
    if (service) return service
    const ws = useWorkspace()
    if (!ws.repos) throw new Error('Aucun dossier ouvert.')
    service = markRaw(new GenerationService(ws.repos, selectBridge()))
    service.subscribe(() => { paused.value = service!.paused; version.value++ })
    service.start()
    return service
  }

  /** Test : remplace le service par un faux. */
  function inject(s: GenerationService) { service = markRaw(s); s.subscribe(() => { paused.value = s.paused; version.value++ }) }

  return {
    paused, version, inject,
    start: () => void get(),
    service: () => get(),
    submit: (...a: Parameters<GenerationService['submit']>) => get().submit(...a),
    retry: (id: string) => get().retry(id),
    cancel: (id: string) => get().cancel(id),
    resume: () => get().resume(),
  }
})
