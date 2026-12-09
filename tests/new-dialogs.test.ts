import { describe, it, expect } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setupApp, PNG } from './ui-helpers'
import NewCharacterDialog from '../src/app/components/NewCharacterDialog.vue'
import NewSceneDialog from '../src/app/components/NewSceneDialog.vue'

describe('NewCharacterDialog', () => {
  it('mode prompt : crée le personnage et lance le portrait', async () => {
    const { plugins, repos, sent } = await setupApp()
    const p = repos.createProject('P')
    const w = mount(NewCharacterDialog, { props: { projectId: p.id }, global: { plugins: [...plugins] } })
    await w.get('[data-test=char-name]').setValue('Sandrine')
    await w.get('[data-test=char-prompt]').setValue('Femme de 30 ans')
    await w.get('[data-test=char-create]').trigger('click')
    await flushPromises()
    expect(repos.listCharacters(p.id).map(c => c.name)).toEqual(['Sandrine'])
    expect(sent.some(m => m.t === 'enqueue')).toBe(true)
    expect(w.emitted('created')).toBeTruthy()
  })
  it('nom vide → message, rien créé', async () => {
    const { plugins, repos } = await setupApp()
    const p = repos.createProject('P')
    const w = mount(NewCharacterDialog, { props: { projectId: p.id }, global: { plugins: [...plugins] } })
    await w.get('[data-test=char-prompt]').setValue('x')
    await w.get('[data-test=char-create]').trigger('click')
    await flushPromises()
    expect(w.get('[data-test=error]').text()).toMatch(/nom/i)
    expect(repos.listCharacters(p.id)).toHaveLength(0)
  })
  it('mode image du projet : portrait défini', async () => {
    const { plugins, repos } = await setupApp()
    const p = repos.createProject('P')
    const a = await repos.addAsset({ projectId: p.id, type: 'image', mime: 'image/png', origin: 'import', ext: 'png' }, PNG)
    const w = mount(NewCharacterDialog, { props: { projectId: p.id }, global: { plugins: [...plugins] } })
    await w.get('[data-test=mode-asset]').trigger('click')
    await w.get('[data-test=char-name]').setValue('Paul')
    await w.get('[data-test=char-asset]').setValue(a.id)
    await w.get('[data-test=char-create]').trigger('click')
    await flushPromises()
    expect(repos.listCharacters(p.id)[0].portraitAssetId).toBe(a.id)
  })
})

describe('NewSceneDialog', () => {
  it('crée une scène depuis un asset avec nom et description', async () => {
    const { plugins, repos } = await setupApp()
    const p = repos.createProject('P')
    const a = await repos.addAsset({ projectId: p.id, type: 'video', mime: 'video/mp4', origin: 'generation', ext: 'mp4' }, PNG)
    const w = mount(NewSceneDialog, { props: { projectId: p.id }, global: { plugins: [...plugins] } })
    await w.get('[data-test=scene-name]').setValue('Cour')
    await w.get('[data-test=scene-desc]').setValue('Au crépuscule')
    await w.get('[data-test=scene-asset]').setValue(a.id)
    await w.get('[data-test=scene-create]').trigger('click')
    await flushPromises()
    expect(repos.listScenes(p.id)[0]).toMatchObject({ name: 'Cour', description: 'Au crépuscule', assetId: a.id })
  })
  it('description facultative ; nom vide refusé', async () => {
    const { plugins, repos } = await setupApp()
    const p = repos.createProject('P')
    const w = mount(NewSceneDialog, { props: { projectId: p.id }, global: { plugins: [...plugins] } })
    await w.get('[data-test=scene-create]').trigger('click')
    expect(repos.listScenes(p.id)).toHaveLength(0)
    await w.get('[data-test=scene-name]').setValue('Vide')
    await w.get('[data-test=scene-create]').trigger('click')
    await flushPromises()
    expect(repos.listScenes(p.id)[0]).toMatchObject({ name: 'Vide', description: '', assetId: null })
  })
})
