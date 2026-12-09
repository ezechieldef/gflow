import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setupApp, PNG } from './ui-helpers'
import GenerationView from '../src/app/views/GenerationView.vue'
import TrashView from '../src/app/components/TrashView.vue'

async function mk(opts: { status?: string; width?: number; height?: number; video?: boolean } = {}) {
  const app = await setupApp()
  const p = app.repos.createProject('P')
  const a = await app.repos.addAsset({ projectId: p.id, type: opts.video ? 'video' : 'image', mime: opts.video ? 'video/mp4' : 'image/png', origin: 'generation', ext: opts.video ? 'mp4' : 'png', duration: opts.video ? 8 : undefined, width: opts.width ?? 1080, height: opts.height ?? 1920 }, PNG)
  const c = app.repos.createCharacter(p.id, 'Sandrine')
  const g = app.repos.createGeneration({ projectId: p.id, type: opts.video ? 'video' : 'image', prompt: 'Une rue', finalPrompt: 'PROMPT FINAL\nGénère une image 9:16', settings: { ratio: '9:16' } }, [{ type: 'character', refId: c.id }])
  app.repos.updateGeneration(g.id, { status: (opts.status ?? 'terminée') as any, assetId: a.id, error: opts.status === 'échec' ? 'Gemini a refusé : x' : null })
  await app.router.push(`/p/${p.id}/generation/${g.id}`)
  const w = mount(GenerationView, { global: { plugins: [...app.plugins] } })
  await flushPromises()
  return { ...app, p, a, c, g, w }
}

describe('GenerationView', () => {
  it('affiche prompt, ingrédients et statut', async () => {
    const { w } = await mk()
    expect(w.text()).toContain('Une rue')
    expect(w.text()).toContain('PROMPT FINAL')
    expect(w.text()).toContain('Sandrine')
    expect(w.text()).toContain('terminée')
  })
  it('badge « format différent » quand le ratio réel ne correspond pas', async () => {
    const { w } = await mk({ width: 1920, height: 1080 })
    expect(w.text()).toContain('format différent')
  })
  it('pas de badge quand le format est respecté', async () => {
    const { w } = await mk()
    expect(w.text()).not.toContain('format différent')
  })
  it('Relancer crée une nouvelle génération (l’ancienne reste)', async () => {
    const { w, repos, p, sent } = await mk()
    await w.get('[data-test=rerun]').trigger('click')
    await flushPromises()
    const gens = repos.listGenerations(p.id)
    expect(gens).toHaveLength(2)
    expect(gens[0].finalPrompt).toBe(gens[1].finalPrompt)
    expect(sent.some(m => m.t === 'enqueue')).toBe(true)
  })
  it('génération en échec : message et bouton Relancer', async () => {
    const { w } = await mk({ status: 'échec' })
    expect(w.text()).toContain('Gemini a refusé : x')
    expect(w.find('[data-test=rerun]').exists()).toBe(true)
  })
  it('Promouvoir en personnage crée le personnage avec cet asset en portrait', async () => {
    const { w, repos, p, a } = await mk()
    await w.get('[data-test=promote-character]').trigger('click')
    await w.get('[data-test=promote-name]').setValue('Nouvelle')
    await w.get('[data-test=promote-ok]').trigger('click')
    await flushPromises()
    const c = repos.listCharacters(p.id).find(x => x.name === 'Nouvelle')!
    expect(c.portraitAssetId).toBe(a.id)
  })
  it('ajoute la vidéo à un nouveau montage depuis sa génération', async () => {
    const { w, repos, p, a } = await mk({ video: true })
    await w.get('[data-test=add-to-montage]').trigger('click')
    await w.get('[aria-label="Nom du montage"]').setValue('Ruelle')
    await w.get('[role=dialog] button:last-child').trigger('click')
    await flushPromises()
    const item = repos.editing.listMontages(p.id)[0]
    expect(item).toMatchObject({ name: 'Ruelle', ratio: '9:16' })
    expect(repos.editing.listClips(item.id)[0]).toMatchObject({ assetId: a.id, trimStart: 0, trimEnd: 8, speed: 1 })
  })
  it('Télécharger déclenche un téléchargement', async () => {
    const { w } = await mk()
    if (!URL.createObjectURL) (URL as any).createObjectURL = () => 'blob:x'
    if (!URL.revokeObjectURL) (URL as any).revokeObjectURL = () => {}
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await w.get('[data-test=download]').trigger('click')
    await flushPromises()
    expect(click).toHaveBeenCalled()
    click.mockRestore()
  })
  it('Supprimer un asset utilisé affiche les usages avant de déplacer en corbeille', async () => {
    const { w, repos, p, a } = await mk()
    const board = repos.editing.createStoryboard(p.id, 'Ruelle')
    const step = repos.editing.addStep(board)
    repos.editing.updateStep(step, { name: 'Plan', prompt: '', duration: null, ingredients: [{ type: 'image', refId: a.id }] })
    await w.get('[data-test=delete]').trigger('click')
    expect(w.get('[role=dialog]').text()).toContain('Ruelle')
    expect(repos.getAsset(a.id)).not.toBeNull()
    await w.get('[data-test=confirm-ok]').trigger('click')
    await flushPromises()
    expect(repos.getAsset(a.id)).toBeNull()
    expect(repos.listTrash(p.id).some(t => t.kind === 'asset')).toBe(true)
  })
})

describe('TrashView', () => {
  it('restaure un élément', async () => {
    const { repos, p, a, plugins } = await mk()
    await repos.trashAsset(a.id)
    const w = mount(TrashView, { props: { projectId: p.id }, global: { plugins: [...plugins] } })
    await w.get(`[data-test=restore-${a.id}]`).trigger('click')
    await flushPromises()
    expect(repos.getAsset(a.id)).not.toBeNull()
  })
  it('vider la corbeille demande confirmation puis supprime', async () => {
    const { repos, p, a, plugins } = await mk()
    await repos.trashAsset(a.id)
    const w = mount(TrashView, { props: { projectId: p.id }, global: { plugins: [...plugins] } })
    await w.get('[data-test=empty]').trigger('click')
    expect(repos.listTrash(p.id)).toHaveLength(1)
    await w.get('[data-test=confirm-ok]').trigger('click')
    await flushPromises()
    expect(repos.listTrash(p.id)).toHaveLength(0)
  })
  it('corbeille vide → message', async () => {
    const { p, plugins } = await mk()
    expect(mount(TrashView, { props: { projectId: p.id }, global: { plugins: [...plugins] } }).text()).toContain('vide')
  })
})
