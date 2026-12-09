import { describe, it, expect } from 'vitest'
import { setupApp, PNG } from './ui-helpers'
import { createCharacterFromAsset, createCharacterFromPrompt } from '../src/app/services/characters'

describe('nouveau personnage', () => {
  it('depuis un prompt : génère le portrait ciblé sur le personnage', async () => {
    const { repos, service, sent } = await setupApp()
    const p = repos.createProject('P')
    const c = await createCharacterFromPrompt(repos, service, p.id, 'Sandrine', 'Femme de 30 ans, robe jaune', '9:16')
    const gens = repos.listPromptHistory(c.id)
    expect(gens).toHaveLength(1)
    expect(gens[0]).toMatchObject({ targetKind: 'portrait', prompt: 'Femme de 30 ans, robe jaune' })
    expect(sent.filter(m => m.t === 'enqueue')).toHaveLength(1)
  })
  it('portrait réussi → le corps est lancé avec le portrait en référence', async () => {
    const { repos, service, sent, receive } = await setupApp()
    const p = repos.createProject('P')
    const c = await createCharacterFromPrompt(repos, service, p.id, 'Sandrine', 'Femme', '9:16')
    const portraitGen = repos.listPromptHistory(c.id)[0]
    await receive({ t: 'result', generationId: portraitGen.id, ok: true, mime: 'image/png', b64: 'iVBORw==' })
    const history = repos.listPromptHistory(c.id)
    expect(history).toHaveLength(2)
    const body = history.find(g => g.targetKind === 'body')!
    const portraitAsset = repos.getCharacter(c.id)!.portraitAssetId
    expect(repos.listIngredients(body.id)).toEqual([{ type: 'asset', refId: portraitAsset }])
    const enq = sent.filter(m => m.t === 'enqueue') as any[]
    expect(enq.at(-1).task.files).toHaveLength(1)
  })
  it('portrait en échec → pas de corps lancé', async () => {
    const { repos, service, receive } = await setupApp()
    const p = repos.createProject('P')
    const c = await createCharacterFromPrompt(repos, service, p.id, 'S', 'x', '9:16')
    const g = repos.listPromptHistory(c.id)[0]
    await receive({ t: 'result', generationId: g.id, ok: false, code: 'refus', message: 'refusé' })
    expect(repos.listPromptHistory(c.id)).toHaveLength(1)
  })
  it('depuis une image existante : portrait courant défini', async () => {
    const { repos } = await setupApp()
    const p = repos.createProject('P')
    const a = await repos.addAsset({ projectId: p.id, type: 'image', mime: 'image/png', origin: 'import', ext: 'png' }, PNG)
    const c = createCharacterFromAsset(repos, p.id, 'Paul', a.id)
    expect(repos.getCharacter(c.id)!.portraitAssetId).toBe(a.id)
    expect(repos.listCharacterImages(c.id, 'portrait')).toHaveLength(1)
  })
  it('nom vide refusé', async () => {
    const { repos, service } = await setupApp()
    const p = repos.createProject('P')
    await expect(createCharacterFromPrompt(repos, service, p.id, '  ', 'x', '9:16')).rejects.toThrow(/nom/i)
  })
})
