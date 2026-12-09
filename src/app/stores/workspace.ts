import { defineStore } from 'pinia'
import { markRaw, shallowRef } from 'vue'
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'
import { AtelierDb } from '../../storage/db'
import { FsaFileStore, type FileStore } from '../../storage/file-store'
import { ensurePermission, loadHandle, saveHandle } from '../../storage/handle-store'
import { Repos } from '../../storage/repos'

export type WorkspaceStatus = 'loading' | 'no-folder' | 'need-permission' | 'ready' | 'error'

export const useWorkspace = defineStore('workspace', () => {
  const status = shallowRef<WorkspaceStatus>('loading')
  const error = shallowRef<string | null>(null)
  const folderName = shallowRef('')
  const writeError = shallowRef<string | null>(null)
  const repos = shallowRef<Repos | null>(null)
  const files = shallowRef<FileStore | null>(null)
  let handle: FileSystemDirectoryHandle | null = null

  async function open(h: FileSystemDirectoryHandle) {
    try {
      handle = h
      folderName.value = h.name
      const store = new FsaFileStore(h)
      const db = await AtelierDb.open(store, {
        locateFile: () => wasmUrl,
        onError: e => { writeError.value = e.message },
      })
      files.value = markRaw(store)
      repos.value = markRaw(new Repos(db, store))
      status.value = 'ready'
      error.value = null
      writeError.value = null
    } catch (e) {
      error.value = (e as Error).message
      status.value = 'error'
    }
  }

  async function init() {
    const h = await loadHandle().catch(() => null)
    if (!h) return void (status.value = 'no-folder')
    handle = h
    folderName.value = h.name
    const p = await ensurePermission(h, false)
    if (p === 'granted') await open(h)
    else status.value = 'need-permission'
  }

  async function chooseFolder() {
    try {
      const h = await window.showDirectoryPicker({ mode: 'readwrite' })
      await saveHandle(h)
      await open(h)
    } catch (e) {
      if ((e as DOMException).name !== 'AbortError') {
        error.value = (e as Error).message
        status.value = 'error'
      }
    }
  }

  async function reauthorize() {
    if (!handle) return chooseFolder()
    const p = await ensurePermission(handle, true)
    if (p === 'granted') await open(handle)
    else status.value = 'need-permission'
  }

  async function retryWrite() {
    if (handle && (await ensurePermission(handle, true)) !== 'granted') return
    try { await repos.value!.db.flush(); writeError.value = null } catch (e) { writeError.value = (e as Error).message }
  }

  return { status, error, writeError, retryWrite, folderName, repos, files, init, chooseFolder, reauthorize }
})
