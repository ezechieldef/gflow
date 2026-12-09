import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { setupApp, PNG } from './ui-helpers'
import PromptBar from '../src/app/components/PromptBar.vue'

async function mk() {
  const app = await setupApp()
  const p = app.repos.createProject('P')
  const w = mount(PromptBar, { props: { projectId: p.id }, global: { plugins: [...app.plugins] } })
  return { ...app, p, w }
}

describe('PromptBar', () => {
  it('Générer est désactivé si texte vide et aucun ingrédient', async () => {
    const { w } = await mk()
    expect((w.get('[data-test=generate]').element as HTMLButtonElement).disabled).toBe(true)
    await w.get('[data-test=text]').setValue('Une rue')
    expect((w.get('[data-test=generate]').element as HTMLButtonElement).disabled).toBe(false)
  })
  it('émet submit avec texte, type, format', async () => {
    const { w, p } = await mk()
    await w.get('[data-test=text]').setValue('Une rue')
    await w.get('[data-test=kind] button[aria-pressed="false"]').trigger('click')
    await w.get('[data-test=ratio] [data-ratio="9:16"]').trigger('click')
    await w.get('[data-test=generate]').trigger('click')
    expect(w.emitted('submit')![0][0]).toEqual({
      projectId: p.id, text: 'Une rue', kind: 'video', ratio: '9:16', ingredients: [], finalPromptOverride: undefined,
    })
  })
  it('propose cinq formats pour une image et seulement 9:16 / 16:9 pour une vidéo', async () => {
    const { w } = await mk()
    const formats = () => w.findAll('[data-test=ratio] [data-ratio]').map(b => b.attributes('data-ratio'))
    expect(formats()).toEqual(['1:1', '9:16', '3:4', '4:3', '16:9'])
    await w.get('[data-test=ratio] [data-ratio="3:4"]').trigger('click')
    await w.get('[data-test=text]').setValue('Un portrait')
    await w.get('[data-test=generate]').trigger('click')
    expect(w.emitted('submit')![0][0]).toMatchObject({ ratio: '3:4' })
    await w.get('[data-test=kind] button:last-child').trigger('click')
    expect(formats()).toEqual(['9:16', '16:9'])
  })
  it('un format image sans équivalent vidéo retombe sur 16:9 en passant à la vidéo', async () => {
    const { w } = await mk()
    await w.get('[data-test=ratio] [data-ratio="1:1"]').trigger('click')
    await w.get('[data-test=kind] button:last-child').trigger('click')
    await w.get('[data-test=text]').setValue('Un clip')
    await w.get('[data-test=generate]').trigger('click')
    expect(w.emitted('submit')![0][0]).toMatchObject({ kind: 'video', ratio: '16:9' })
  })
  it('inclut la durée souhaitée pour la vidéo', async () => {
    const { w } = await mk()
    await w.get('[data-test=text]').setValue('Une rue')
    await w.get('[data-test=kind] button:last-child').trigger('click')
    await w.get('[data-test=duration]').setValue('6')
    expect((w.get('[data-test=final-prompt]').element as HTMLTextAreaElement).value).toContain('6 secondes')
    await w.get('[data-test=generate]').trigger('click')
    expect(w.emitted('submit')![0][0]).toMatchObject({ durationSec: 6 })
  })
  it('le prompt final reflète buildPrompt et inclut les ingrédients', async () => {
    const { w, repos, p } = await mk()
    const c = repos.createCharacter(p.id, 'Sandrine')
    repos.updateCharacter(c.id, { voice: 'Voix douce' })
    const a = await repos.addAsset({ projectId: p.id, type: 'image', mime: 'image/png', origin: 'import', ext: 'png' }, PNG)
    repos.setCharacterImage(c.id, 'portrait', a.id)
    ;(w.vm as any).setIngredients([{ type: 'character', refId: c.id }])
    await w.get('[data-test=text]').setValue('Elle sourit')
    const fp = (w.get('[data-test=final-prompt]').element as HTMLTextAreaElement).value
    expect(fp).toContain('Image 1 : Sandrine (portrait).')
    expect(fp).toContain('Voix douce')
    expect(fp).toContain('Elle sourit')
    expect(fp).toContain('Génère une image 16:9')
  })
  it('un prompt final modifié est envoyé tel quel', async () => {
    const { w } = await mk()
    await w.get('[data-test=text]').setValue('Une rue')
    await w.get('[data-test=final-prompt]').setValue('MON PROMPT')
    await w.get('[data-test=generate]').trigger('click')
    expect((w.emitted('submit')![0][0] as any).finalPromptOverride).toBe('MON PROMPT')
  })
  it('réinitialise après envoi', async () => {
    const { w } = await mk()
    await w.get('[data-test=text]').setValue('x')
    await w.get('[data-test=generate]').trigger('click')
    expect((w.get('[data-test=text]').element as HTMLTextAreaElement).value).toBe('')
  })
})
