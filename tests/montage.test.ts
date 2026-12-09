import { describe, expect, it } from 'vitest'
import { clipDuration, locateTime, outputSize, sourceTime, timeline } from '../src/app/services/timeline'
import { PNG, setupApp } from './ui-helpers'

describe('timeline', () => {
  it('calcule les durées, les coupes et les temps sources', () => {
    const a = { trimStart: 2, trimEnd: 6, speed: 2 }
    const b = { trimStart: 1, trimEnd: 4, speed: .5 }
    expect(clipDuration(a)).toBe(2)
    expect(sourceTime(a, 1.5)).toBe(5)
    expect(sourceTime(a, -1)).toBe(2)
    expect(sourceTime(a, 8)).toBe(6)
    const layout = timeline([a, b])
    expect(layout.total).toBe(8)
    expect(locateTime(layout.segments, 2)?.source).toBe(1)
    expect(locateTime(layout.segments, 5)?.source).toBe(2.5)
    expect(locateTime(layout.segments, 8)?.source).toBe(4)
  })

  it('dimensionne le canevas en fonction du plus grand petit côté', () => {
    expect(outputSize('9:16', [{ width: 1280, height: 720 }, { width: 1440, height: 2560 }])).toEqual({ width: 1080, height: 1920 })
    expect(outputSize('16:9', [{ width: 720, height: 1280 }])).toEqual({ width: 1280, height: 720 })
  })
})

describe('montages enregistrés', () => {
  it('garde des positions contiguës, valide les plages et signale les usages', async () => {
    const { repos } = await setupApp()
    const p = repos.createProject('P')
    const q = repos.createProject('Q')
    const createVideo = (projectId: string) => repos.addAsset({ projectId, type: 'video', mime: 'video/mp4', origin: 'import', ext: 'mp4', duration: 8 }, PNG)
    const [media, foreign] = await Promise.all([createVideo(p.id), createVideo(q.id)])
    const id = repos.editing.createMontage(p.id, 'Film')
    expect(() => repos.editing.addClip(id, foreign.id)).toThrow('introuvable')
    const clip = repos.editing.addClip(id, media.id)
    expect(() => repos.editing.updateClip(id, clip, 0, 9, 1)).toThrow()
    expect(() => repos.editing.updateClip(id, clip, 0, 8, 3.5)).toThrow()
    repos.editing.updateClip(id, clip, 2, 6, 2)
    const copy = repos.editing.duplicateClip(id, clip)
    repos.editing.moveClip(id, copy, clip)
    expect(repos.editing.listClips(id).map(item => item.id)).toEqual([copy, clip])
    expect(repos.editing.listMontages(p.id)[0]).toMatchObject({ duration: 4, clipCount: 2 })
    expect(repos.assetUsages(media.id)).toContainEqual({ kind: 'montage', id, name: 'Film' })
    repos.editing.removeClip(id, copy)
    expect(repos.editing.listClips(id)[0]).toMatchObject({ id: clip, position: 1 })
    await repos.trash('montage', id)
    expect(repos.listTrash(p.id)[0]).toMatchObject({ kind: 'montage', id })
    await repos.restore('montage', id)
    expect(repos.editing.listClips(id)).toHaveLength(1)
  })

  it('conserve les exports séparés et réutilisables', async () => {
    const { repos } = await setupApp()
    const p = repos.createProject('P')
    const media = { width: 1280, height: 720, duration: 8 }
    const files = await Promise.all([repos.addMontageExport(p.id, 'Bande', media, PNG), repos.addMontageExport(p.id, 'Bande', media, PNG)])
    expect(files.map(asset => asset.path.split('/').slice(-2).join('/'))).toEqual(['exports/Bande.mp4', 'exports/Bande-2.mp4'])
    expect(files[0]).toMatchObject({ type: 'video', origin: 'montage' })
    const montage = repos.editing.createMontage(p.id, 'Suite')
    expect(repos.editing.addClip(montage, files[0].id)).toBeTruthy()
  })
})

it('retire le fichier si l’export est annulé pendant l’écriture', async () => {
  const { repos, files } = await setupApp()
  const p = repos.createProject('P')
  const cancel = new AbortController()
  const original = files.write.bind(files)
  files.write = async (path, bytes) => {
    await original(path, bytes)
    if (path.endsWith('.mp4')) cancel.abort()
  }
  const media = { width: 320, height: 180, duration: 1 }
  await expect(repos.addMontageExport(p.id, 'Bande', media, PNG, cancel.signal)).rejects.toMatchObject({ name: 'AbortError' })
  expect(repos.listAssets(p.id)).toEqual([])
  expect(await files.list(`projects/${p.id}/exports`)).toEqual([])
})
