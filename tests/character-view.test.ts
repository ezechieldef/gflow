import { describe, it, expect } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setupApp, PNG } from './ui-helpers'
import CharacterView from '../src/app/views/CharacterView.vue'

async function mk() {
  const app = await setupApp()
  const p = app.repos.createProject('P')
  const c = app.repos.createCharacter(p.id, 'Sandrine')
  const a1 = await app.repos.addAsset({ projectId: p.id, type: 'image', mime: 'image/png', origin: 'generation', ext: 'png' }, PNG)
  const a2 = await app.repos.addAsset({ projectId: p.id, type: 'image', mime: 'image/png', origin: 'generation', ext: 'png' }, PNG)
  app.repos.setCharacterImage(c.id, 'portrait', a1.id)
  app.repos.setCharacterImage(c.id, 'portrait', a2.id)
  await app.router.push(`/p/${p.id}/character/${c.id}`)
  const w = mount(CharacterView, { global: { plugins: [...app.plugins] } })
  await flushPromises()
  return { ...app, p, c, a1, a2, w }
}

describe('CharacterView', () => {
  it('affiche et enregistre voix et infos au blur', async () => {
    const { w, repos, c } = await mk()
    expect((w.get('[data-test=name]').element as HTMLInputElement).value).toBe('Sandrine')
    await w.get('[data-test=voice]').setValue('Voix douce')
    await w.get('[data-test=voice]').trigger('blur')
    await w.get('[data-test=infos]').setValue('30 ans')
    await w.get('[data-test=infos]').trigger('blur')
    expect(repos.getCharacter(c.id)).toMatchObject({ voice: 'Voix douce', infos: '30 ans' })
  })
  it('bascule Portrait / Corps', async () => {
    const { w } = await mk()
    expect(w.findAll('[data-test=version]')).toHaveLength(2)
    await w.get('[data-test=kind-body]').trigger('click')
    expect(w.findAll('[data-test=version]')).toHaveLength(0)
  })
  it('« Que voulez-vous modifier ? » génère avec l’image actuelle en ingrédient et la cible', async () => {
    const { w, repos, c, a2, sent } = await mk()
    await w.get('[data-test=modify]').setValue('Ajoute des lunettes')
    await w.get('[data-test=modify-go]').trigger('click')
    await flushPromises()
    const g = repos.listPromptHistory(c.id)[0]
    expect(g).toMatchObject({ targetCharacterId: c.id, targetKind: 'portrait', prompt: 'Ajoute des lunettes' })
    expect(repos.listIngredients(g.id)).toEqual([{ type: 'asset', refId: a2.id }])
    expect(sent.some(m => m.t === 'enqueue')).toBe(true)
  })
  it('historique : Relancer crée une nouvelle génération ; Réutiliser remplit le champ', async () => {
    const { w, repos, c } = await mk()
    await w.get('[data-test=modify]').setValue('Cheveux courts')
    await w.get('[data-test=modify-go]').trigger('click')
    await flushPromises()
    const g = repos.listPromptHistory(c.id)[0]
    await w.get(`[data-test=rerun-${g.id}]`).trigger('click')
    await flushPromises()
    expect(repos.listPromptHistory(c.id)).toHaveLength(2)
    await w.get('[data-test=modify]').setValue('')
    await w.get(`[data-test=reuse-${g.id}]`).trigger('click')
    expect((w.get('[data-test=modify]').element as HTMLTextAreaElement).value).toBe('Cheveux courts')
  })
  it('cliquer une ancienne version la rétablit comme courante', async () => {
    const { w, repos, c, a1 } = await mk()
    const versions = w.findAll('[data-test=version]')
    const oldIdx = repos.listCharacterImages(c.id, 'portrait').findIndex(v => v.assetId === a1.id)
    await versions[oldIdx].trigger('click')
    expect(repos.getCharacter(c.id)!.portraitAssetId).toBe(a1.id)
  })
  it('favori basculable', async () => {
    const { w, repos, c } = await mk()
    await w.get('[data-test=favorite]').trigger('click')
    expect(repos.getCharacter(c.id)!.favorite).toBe(1)
  })
})
