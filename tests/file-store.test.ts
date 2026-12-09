import 'fake-indexeddb/auto'
import { describe, it, expect } from 'vitest'
import { MemoryFileStore, safeName } from '../src/storage/file-store'
import { saveHandle, loadHandle } from '../src/storage/handle-store'

const b = (...n: number[]) => new Uint8Array(n)

describe('MemoryFileStore', () => {
  it('write puis read rend les mêmes octets', async () => {
    const s = new MemoryFileStore()
    await s.write('a/b/c.bin', b(1, 2, 3))
    expect([...(await s.read('a/b/c.bin'))!]).toEqual([1, 2, 3])
  })
  it('read d’un fichier absent renvoie null', async () => {
    expect(await new MemoryFileStore().read('x')).toBeNull()
  })
  it('writeAtomic remplace un fichier existant', async () => {
    const s = new MemoryFileStore()
    await s.write('f', b(1))
    await s.writeAtomic('f', b(9, 9))
    expect([...(await s.read('f'))!]).toEqual([9, 9])
  })
  it('move déplace et exists/list reflètent', async () => {
    const s = new MemoryFileStore()
    await s.write('d/x', b(1))
    await s.move('d/x', 'e/y')
    expect(await s.exists('d/x')).toBe(false)
    expect(await s.exists('e/y')).toBe(true)
    expect(await s.list('e')).toEqual(['y'])
  })
  it('remove supprime', async () => {
    const s = new MemoryFileStore()
    await s.write('f', b(1))
    await s.remove('f')
    expect(await s.exists('f')).toBe(false)
  })
})

describe('safeName', () => {
  it('retire les caractères de chemin', () => {
    const n = safeName('Sandrine/👩:corps')
    expect(n).not.toMatch(/[\/\\:*?"<>|]/)
    expect(n).toContain('Sandrine')
  })
  it('vide → sans-nom', () => {
    expect(safeName('   ')).toBe('sans-nom')
  })
})

describe('handle-store', () => {
  it('saveHandle puis loadHandle rend le handle', async () => {
    expect(await loadHandle()).toBeNull()
    const h = { kind: 'directory', name: 'Atelier' } as unknown as FileSystemDirectoryHandle
    await saveHandle(h)
    expect((await loadHandle())?.name).toBe('Atelier')
  })
})
