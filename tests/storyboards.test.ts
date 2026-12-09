import { describe, expect, it } from 'vitest'
import { toB64 } from '../src/messaging/bytes'
import { exportStoryboardJson, montageFromStoryboard, prepareStep, stepNeedsReview, validateStoryboardJson } from '../src/app/services/storyboards'
import { PNG, setupApp } from './ui-helpers'

async function setup() {
  const app = await setupApp()
  const p = app.repos.createProject('P')
  const editing = app.repos.editing
  return { ...app, p, editing }
}

describe('JSON de storyboard', () => {
  it('valide, trie les numéros non contigus, résout le projet et exporte les positions courantes', async () => {
    const { repos, p, editing } = await setup()
    const c = repos.createCharacter(p.id, '  Anna   Martin ')
    const image = await repos.addAsset({ projectId: p.id, type: 'image', mime: 'image/png', origin: 'import', ext: 'png' }, PNG)
    const report = validateStoryboardJson(JSON.stringify([
      { step: 8, prompt: '', ingredients: ['V@3', 'P@{ANNA martin}', 'VM@absent'] },
      { step: 3, name: 'Arrivée', prompt: 'Bonjour', duration: 7, ingredients: [`IM@${image.id}`] },
    ]), repos, p.id)
    expect(report.errors).toEqual([])
    expect(report.missing[0]).toContain('Étape 8, ingrédient 3')
    const board = editing.importSteps(p.id, 'Film', report.steps)
    const [first, next] = editing.listSteps(board)
    expect(next.ingredients).toEqual([{ type: 'step', refId: first.id }, { type: 'character', refId: c.id }, { type: 'video', refId: null }])
    expect(JSON.parse(exportStoryboardJson(repos, board))).toEqual([
      { step: 1, name: 'Arrivée', prompt: 'Bonjour', duration: 7, ingredients: [`IM@${image.id}`] },
      { step: 2, name: 'Étape 8', prompt: '', ingredients: ['V@1', 'P@  Anna   Martin '] },
    ])
  })

  it('localise les erreurs de forme, les doubles, le plafond et les références futures', async () => {
    const { repos, p } = await setup()
    const parse = (value: unknown) => validateStoryboardJson(JSON.stringify(value), repos, p.id)
    expect(validateStoryboardJson('{', repos, p.id).errors[0]).toMatch(/JSON/)
    expect(parse({ step: 1 }).errors[0]).toContain('tableau')
    const report = parse([
      { step: 1, prompt: 42, duration: 0, extra: true, ingredients: ['V@2', 'X@b', ...Array(9).fill('P@inconnu')] },
      { step: 1, prompt: '', ingredients: [] },
      { step: 2, prompt: 'ok' },
    ])
    expect(report.errors.join(' ')).toMatch(/champ inconnu.*prompt.*duration.*10 ingrédients.*jeton inconnu.*double.*précédente/)
    expect(repos.editing.listStoryboards(p.id)).toHaveLength(0)
  })
})

describe('prises et dépendances', () => {
  it('joint la vidéo retenue sans transformation et signale une prise devenue obsolète', async () => {
    const { repos, p, editing, service, sent } = await setup()
    const board = editing.createStoryboard(p.id, 'Récit', '9:16')
    const source = editing.addStep(board)
    const next = editing.addStep(board)
    editing.updateStep(source, { name: 'Arrivée', prompt: 'Premier plan', duration: 11, ingredients: [] })
    editing.updateStep(next, { name: 'Suite', prompt: '', duration: 7, ingredients: [{ type: 'step', refId: source }] })
    expect(() => prepareStep(repos, next)).toThrow('n’a pas de prise retenue')
    expect(() => editing.moveStep(source, 1)).toThrow('Déplacement impossible')
    const first = await service.submitStep(source)
    await service.handle({ t: 'result', generationId: first, ok: true, mime: 'video/webm', b64: toB64(PNG) })
    expect(editing.getStep(source)?.retainedGenerationId).toBe(first)
    const take = await service.submitStep(next)
    const queued = sent.filter(message => message.t === 'enqueue').at(-1)!
    expect(queued.task).toMatchObject({
      kind: 'video', ratio: '9:16',
      prompt: 'Vidéo 1 : sortie de l’étape 1 « Arrivée ».\n\nGénère une vidéo 9:16\n\nDurée souhaitée : 7 secondes.',
      files: [{ mime: 'video/webm', b64: toB64(PNG) }],
    })
    expect(repos.listIngredients(take)).toEqual([{ type: 'asset', refId: repos.getGeneration(first)?.assetId }])
    await service.handle({ t: 'result', generationId: take, ok: true, mime: 'video/webm', b64: toB64(PNG) })
    expect(stepNeedsReview(repos, editing.getStep(next)!)).toBe(false)
    const newer = await service.submitStep(source)
    await service.handle({ t: 'result', generationId: newer, ok: true, mime: 'video/webm', b64: toB64(PNG) })
    expect(stepNeedsReview(repos, editing.getStep(next)!)).toBe(true)
    editing.retainTake(source, first)
    expect(stepNeedsReview(repos, editing.getStep(next)!)).toBe(false)
    editing.removeStep(source)
    expect(editing.getStep(next)?.ingredients[0]).toEqual({ type: 'step', refId: null })
    expect(repos.getGeneration(first)?.storyboardStepId).toBeNull()
  })

  it('bloque les emplacements vides et onze fichiers malgré dix ingrédients', async () => {
    const { repos, p, editing } = await setup()
    const board = editing.createStoryboard(p.id, 'P')
    const step = editing.addStep(board)
    const image = await repos.addAsset({ projectId: p.id, type: 'image', mime: 'image/png', origin: 'import', ext: 'png' }, PNG)
    const c = repos.createCharacter(p.id, 'S')
    repos.setCharacterImage(c.id, 'portrait', image.id)
    repos.setCharacterImage(c.id, 'body', image.id)
    const draft = { name: 'Plan', prompt: '', duration: null }
    editing.updateStep(step, { ...draft, ingredients: [{ type: 'image', refId: null }] })
    expect(() => prepareStep(repos, step)).toThrow('à compléter')
    const images = Array.from({ length: 9 }, () => ({ type: 'image' as const, refId: image.id }))
    editing.updateStep(step, { ...draft, ingredients: [{ type: 'character', refId: c.id }, ...images] })
    expect(() => prepareStep(repos, step)).toThrow('10 fichiers')
    expect(() => editing.updateStep(step, { ...draft, ingredients: [...images, ...images] })).toThrow('10 ingrédients')
  })

  it('transforme les prises retenues en clips non rognés et dissocie les prises à l’import', async () => {
    const { repos, p, editing } = await setup()
    const board = editing.createStoryboard(p.id, 'Film', '9:16')
    const first = editing.addStep(board)
    editing.addStep(board)
    const media = await repos.addAsset({ projectId: p.id, type: 'video', mime: 'video/mp4', origin: 'generation', ext: 'mp4', duration: 4 }, PNG)
    const take = repos.createGeneration({ projectId: p.id, type: 'video', storyboardStepId: first, prompt: 'P', finalPrompt: '', settings: { ratio: '9:16' } }, [])
    repos.updateGeneration(take.id, { status: 'terminée', assetId: media.id })
    editing.retainTake(first, take.id)
    const result = await montageFromStoryboard(repos, board)
    expect(result.skipped).toEqual(['2. Étape 2'])
    expect(editing.getMontage(result.id)).toMatchObject({ name: 'Film', ratio: '9:16', storyboardId: board })
    expect(editing.listClips(result.id)[0]).toMatchObject({ assetId: media.id, trimStart: 0, trimEnd: 4, speed: 1 })
    editing.importSteps(p.id, 'Film', [{ name: 'Nouveau', prompt: 'ok', ingredients: [], duration: null }], board)
    expect(editing.listSteps(board)).toHaveLength(1)
    expect(repos.getGeneration(take.id)?.storyboardStepId).toBeNull()
  })
})

describe('documentation du JSON de storyboard', () => {
  it('l’exemple de la documentation est valide, et la doc liste les personnages du projet', async () => {
    const { storyboardDoc, STORYBOARD_EXAMPLE } = await import('../src/app/storyboard-doc')
    const app = await setupApp()
    const p = app.repos.createProject('P')
    app.repos.createCharacter(p.id, 'Sandrine')
    const report = validateStoryboardJson(STORYBOARD_EXAMPLE, app.repos, p.id)
    expect(report.errors).toEqual([])
    expect(report.missing).toEqual([])
    expect(report.steps).toHaveLength(2)
    expect(storyboardDoc(['Sandrine'])).toContain('« Sandrine »')
    expect(storyboardDoc()).toContain('pas encore de personnage')
    expect(storyboardDoc()).toContain(STORYBOARD_EXAMPLE)
  })
})

describe('dialogue Importer JSON', () => {
  it('affiche la documentation copiable avec les personnages du projet', async () => {
    const { mount } = await import('@vue/test-utils')
    const { default: Dialog } = await import('../src/app/components/StoryboardImportDialog.vue')
    const app = await setupApp()
    const p = app.repos.createProject('P')
    app.repos.createCharacter(p.id, 'Sandrine')
    const w = mount(Dialog, { props: { projectId: p.id }, global: { plugins: [...app.plugins] } })
    expect(w.get('[data-test=doc-text]').text()).toContain('« Sandrine »')
    expect(w.find('[data-test=copy-doc]').exists()).toBe(true)
  })
})
