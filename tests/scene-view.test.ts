import { describe, it, expect } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setupApp, PNG } from './ui-helpers'
import SceneView from '../src/app/views/SceneView.vue'

async function mk(asset: 'image' | 'video' = 'video') {
  const app = await setupApp()
  const p = app.repos.createProject('P')
  const a = await app.repos.addAsset({ projectId: p.id, type: asset, mime: asset === 'video' ? 'video/mp4' : 'image/png', origin: 'generation', ext: asset === 'video' ? 'mp4' : 'png' }, PNG)
  const s = app.repos.createScene(p.id, { name: 'Cour', description: '', assetId: a.id })
  await app.router.push(`/p/${p.id}/scene/${s.id}`)
  const w = mount(SceneView, { global: { plugins: [...app.plugins] } })
  await flushPromises()
  return { ...app, p, a, s, w }
}

describe('SceneView', () => {
  it('modifie nom et description', async () => {
    const { w, repos, s } = await mk()
    await w.get('[data-test=scene-name]').setValue('Cour de la maison')
    await w.get('[data-test=scene-name]').trigger('blur')
    await w.get('[data-test=scene-desc]').setValue('Au crépuscule')
    await w.get('[data-test=scene-desc]').trigger('blur')
    expect(repos.getScene(s.id)).toMatchObject({ name: 'Cour de la maison', description: 'Au crépuscule' })
  })
  it('un nom vidé n’écrase pas l’ancien', async () => {
    const { w, repos, s } = await mk()
    await w.get('[data-test=scene-name]').setValue('  ')
    await w.get('[data-test=scene-name]').trigger('blur')
    expect(repos.getScene(s.id)!.name).toBe('Cour')
  })
  it('une scène vidéo utilisée comme ingrédient est jointe à la tâche', async () => {
    const { service, sent, p, s } = await mk('video')
    await service.submit({ projectId: p.id, text: 'Elle entre', kind: 'video', ratio: '16:9', ingredients: [{ type: 'scene', refId: s.id }] })
    const enq = sent.find(m => m.t === 'enqueue') as any
    expect(enq.task.files).toHaveLength(1)
    expect(enq.task.files[0].mime).toBe('video/mp4')
  })
  it('scène introuvable → message', async () => {
    const app = await setupApp()
    await app.router.push('/p/x/scene/nope')
    const w = mount(SceneView, { global: { plugins: [...app.plugins] } })
    expect(w.text()).toContain('introuvable')
  })
})
