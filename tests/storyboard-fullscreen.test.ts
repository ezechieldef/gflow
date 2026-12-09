import { describe, it, expect } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setupApp, PNG } from './ui-helpers'
import StoryboardView from '../src/app/views/StoryboardView.vue'

async function mk() {
  const app = await setupApp()
  const p = app.repos.createProject('P')
  const sb = app.repos.editing.createStoryboard(p.id, 'Film', '16:9')
  app.repos.editing.addStep(sb)
  const step = app.repos.editing.listSteps(sb)[0]
  const asset = await app.repos.addAsset({ projectId: p.id, type: 'video', mime: 'video/mp4', origin: 'generation', ext: 'mp4', duration: 4 }, PNG)
  const take = app.repos.createGeneration({ projectId: p.id, type: 'video', prompt: 'x', finalPrompt: 'x', settings: { ratio: '16:9' }, storyboardStepId: step.id }, [])
  app.repos.updateGeneration(take.id, { status: 'terminée', assetId: asset.id })
  const pending = app.repos.createGeneration({ projectId: p.id, type: 'video', prompt: 'y', finalPrompt: 'y', settings: { ratio: '16:9' }, storyboardStepId: step.id }, [])
  await app.router.push(`/p/${p.id}/storyboard/${sb}`)
  const w = mount(StoryboardView, { global: { plugins: [...app.plugins] }, attachTo: document.body })
  await flushPromises()
  return { ...app, w, asset, pending }
}

describe('Storyboard : lecture plein écran', () => {
  it('chaque prise terminée a un bouton plein écran qui ouvre le lecteur, et on peut le fermer', async () => {
    const { w } = await mk()
    // seule la prise terminée propose la lecture (l'autre est en attente)
    expect(w.findAll('[data-test=take-fullscreen]')).toHaveLength(1)
    expect(w.find('[data-test=video-lightbox]').exists()).toBe(false)
    await w.get('[data-test=take-fullscreen]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test=video-lightbox]').exists()).toBe(true)
    await w.get('[data-test=lightbox-close]').trigger('click')
    expect(w.find('[data-test=video-lightbox]').exists()).toBe(false)
    w.unmount()
  })
  it('la vidéo est lue avec ses contrôles', async () => {
    const { w } = await mk()
    await w.get('[data-test=take-fullscreen]').trigger('click')
    await flushPromises()
    const video = w.get('[data-test=lightbox-video]')
    expect(video.attributes('controls')).toBeDefined()
    expect(video.attributes('autoplay')).toBeDefined()
    w.unmount()
  })
})
