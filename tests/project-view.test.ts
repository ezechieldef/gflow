import { describe, it, expect } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setupApp, PNG } from './ui-helpers'
import ProjectView from '../src/app/views/ProjectView.vue'
import { useProject } from '../src/app/stores/project'
import { defineComponent, h } from 'vue'

async function mk(section = 'all') {
  const app = await setupApp()
  const p = app.repos.createProject('BAYLO')
  await app.router.push(`/p/${p.id}/${section}`)
  const w = mount(ProjectView, { global: { plugins: [...app.plugins] } })
  await flushPromises()
  return { ...app, p, w }
}

describe('ProjectView', () => {
  it('affiche la barre latérale façon Flow et la barre de prompt', async () => {
    const { w } = await mk()
    for (const label of ['Tout', 'Personnages', 'Storyboards', 'Montages', 'Générations', 'Importations']) expect(w.get('nav').text()).toContain(label)
    expect(w.find('[data-test=generate]').exists()).toBe(true)
  })
  it('générer crée une génération visible dans le panneau des tâches', async () => {
    const { w, repos, p, sent } = await mk()
    await w.get('[data-test=text]').setValue('Une rue la nuit')
    await w.get('[data-test=generate]').trigger('click')
    await flushPromises()
    expect(repos.listGenerations(p.id)).toHaveLength(1)
    expect(sent.some(m => m.t === 'enqueue')).toBe(true)
    expect(w.get('[data-test=task-panel]').text()).toContain('Une rue la nuit')
  })
  it('Annuler envoie cancel', async () => {
    const { w, sent, repos, p } = await mk()
    await w.get('[data-test=text]').setValue('x')
    await w.get('[data-test=generate]').trigger('click')
    await flushPromises()
    const id = repos.listGenerations(p.id)[0].id
    await w.get(`[data-test=cancel-${id}]`).trigger('click')
    expect(sent).toContainEqual({ t: 'cancel', generationId: id })
  })
  it('file en pause → bandeau et bouton Reprendre', async () => {
    const { w, receive, sent } = await mk()
    await receive({ t: 'state', current: null, queued: [], paused: true })
    await flushPromises()
    expect(w.text()).toContain('quota Gemini')
    await w.get('[data-test=resume]').trigger('click')
    expect(sent).toContainEqual({ t: 'resume' })
  })
  it('erreur de soumission affichée sans planter', async () => {
    const { w, repos, p, files } = await mk()
    const a = await repos.addAsset({ projectId: p.id, type: 'image', mime: 'image/png', origin: 'import', ext: 'png' }, PNG)
    await files.remove(a.path)
    ;(w.findComponent({ name: 'PromptBar' }).vm as any).setIngredients([{ type: 'asset', refId: a.id }])
    await flushPromises()
    await w.get('[data-test=generate]').trigger('click')
    await flushPromises()
    expect(w.get('[data-test=error]').text()).toMatch(/introuvable/i)
  })
})

describe('importFiles', () => {
  it('ajoute images/vidéos et ignore les autres types', async () => {
    const { repos, p, pinia } = await mk()
    let api!: ReturnType<typeof useProject>
    mount(defineComponent({ setup() { api = useProject(() => p.id); return () => h('div') } }), { global: { plugins: [pinia] } })
    const r = await api.importFiles([
      new File([PNG], 'a.png', { type: 'image/png' }),
      new File(['x'], 'notes.txt', { type: 'text/plain' }),
    ])
    expect(r).toEqual({ added: 1, skipped: ['notes.txt'] })
    expect(repos.listAssets(p.id)).toHaveLength(1)
  })
})

describe('galerie du projet', () => {
  it('filtre les générations et importations par type et inverse l’ordre chronologique', async () => {
    const { w, repos, p, receive } = await mk()
    repos.createGeneration({ projectId: p.id, type: 'video', prompt: 'Ancien clip', finalPrompt: '', settings: { ratio: '9:16' } }, [])
    repos.createGeneration({ projectId: p.id, type: 'image', prompt: 'Une image', finalPrompt: '', settings: { ratio: '16:9' } }, [])
    repos.createGeneration({ projectId: p.id, type: 'video', prompt: 'Nouveau clip', finalPrompt: '', settings: { ratio: '16:9' } }, [])
    await repos.addAsset({ projectId: p.id, type: 'image', mime: 'image/png', origin: 'import', ext: 'png' }, PNG)
    await receive({ t: 'state', current: null, queued: [], paused: false })
    await flushPromises()

    expect(w.findAll('[data-test=generation-card]')).toHaveLength(3)
    expect(w.findAll('[data-test=import-card]')).toHaveLength(1)
    await w.get('[data-test=media-filter] button:last-child').trigger('click')
    const cards = () => w.findAll('[data-test=generation-card]').map(card => card.get('.media-label').text())
    expect(cards()).toEqual(['Nouveau clip', 'Ancien clip'])
    expect(w.findAll('[data-test=import-card]')).toHaveLength(0)
    await w.get('[data-test=media-sort] button:last-child').trigger('click')
    expect(cards()).toEqual(['Ancien clip', 'Nouveau clip'])
    await w.get('[data-test=media-filter] button:nth-child(2)').trigger('click')
    expect(cards()).toEqual(['Une image'])
    expect(w.findAll('[data-test=import-card]')).toHaveLength(1)
  })
})

describe('recherche et fusion de la galerie', () => {
  it('mêle les personnages aux médias, filtre par recherche, et les masque avec le filtre de type', async () => {
    const app = await setupApp()
    const p = app.repos.createProject('BAYLO')
    app.repos.createGeneration({ projectId: p.id, type: 'image', prompt: 'Une rue la nuit', finalPrompt: '', settings: { ratio: '16:9' } }, [])
    app.repos.createGeneration({ projectId: p.id, type: 'image', prompt: 'Un désert', finalPrompt: '', settings: { ratio: '16:9' } }, [])
    app.repos.createCharacter(p.id, 'Sandrine')
    await app.router.push(`/p/${p.id}/all`)
    const w = mount(ProjectView, { global: { plugins: [...app.plugins] } })
    await flushPromises()
    expect(w.findAll('[data-test=generation-card]')).toHaveLength(2)
    expect(w.findAll('[data-test=character-card]')).toHaveLength(1)

    await w.get('[data-test=search]').setValue('désert')
    expect(w.findAll('[data-test=generation-card]')).toHaveLength(1)
    expect(w.findAll('[data-test=character-card]')).toHaveLength(0)
    await w.get('[data-test=search]').setValue('sandrine')
    expect(w.findAll('[data-test=generation-card]')).toHaveLength(0)
    expect(w.findAll('[data-test=character-card]')).toHaveLength(1)

    await w.get('[data-test=search]').setValue('')
    await w.get('[data-test=media-filter] button:nth-child(2)').trigger('click')
    expect(w.findAll('[data-test=character-card]')).toHaveLength(0)
    expect(w.findAll('[data-test=generation-card]')).toHaveLength(2)
  })
  it('la section Vidéos applique le filtre vidéo', async () => {
    const app = await setupApp()
    const p = app.repos.createProject('BAYLO')
    app.repos.createGeneration({ projectId: p.id, type: 'image', prompt: 'Une image', finalPrompt: '', settings: { ratio: '16:9' } }, [])
    app.repos.createGeneration({ projectId: p.id, type: 'video', prompt: 'Un clip', finalPrompt: '', settings: { ratio: '16:9' } }, [])
    await app.router.push(`/p/${p.id}/videos`)
    const w = mount(ProjectView, { global: { plugins: [...app.plugins] } })
    await flushPromises()
    expect(w.findAll('[data-test=generation-card]')).toHaveLength(1)
    expect(w.get('nav').text()).toContain('Vidéos')
  })
  it('le composer est absent des storyboards et de la corbeille mais la file reste visible', async () => {
    const { w } = await mk('storyboards')
    expect(w.find('[data-test=generate]').exists()).toBe(false)
    expect(w.find('[data-test=task-panel]').exists()).toBe(true)
  })
})
