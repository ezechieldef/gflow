import { describe, it, expect } from 'vitest'
import { buildPrompt, type PromptInput } from '../src/prompt/build-prompt'
import type { Character, Scene, Asset } from '../src/storage/types'

const sandrine = { id: 'c1', name: 'Sandrine', infos: 'Femme de 30 ans, robe jaune', voice: 'Voix douce et grave', portraitAssetId: 'a1', bodyAssetId: 'a2' } as Character
const cour = { id: 's1', name: 'Cour de la maison', description: 'Une cour poussiéreuse au crépuscule', assetId: 'a3' } as Scene
const base = { text: 'Elle marche vers la porte.', kind: 'video', ratio: '16:9' } as const

describe('buildPrompt', () => {
  it('personnage avec portrait et corps → deux images dans l’ordre, infos et voix', () => {
    const r = buildPrompt({ ...base, ingredients: [{ type: 'character', character: sandrine, hasPortrait: true, hasBody: true }] })
    expect(r.finalPrompt).toContain('Image 1 : Sandrine (portrait). Image 2 : Sandrine (corps).')
    expect(r.finalPrompt).toContain('Femme de 30 ans, robe jaune')
    expect(r.finalPrompt).toContain('Voix douce et grave')
    expect(r.attachments).toEqual([{ assetId: 'a1', label: 'Sandrine (portrait)' }, { assetId: 'a2', label: 'Sandrine (corps)' }])
  })
  it('scène → Image 3 et description', () => {
    const r = buildPrompt({ ...base, ingredients: [
      { type: 'character', character: sandrine, hasPortrait: true, hasBody: true },
      { type: 'scene', scene: cour }] })
    expect(r.finalPrompt).toContain('Image 3 : scène “Cour de la maison”')
    expect(r.finalPrompt).toContain('Une cour poussiéreuse au crépuscule')
    expect(r.attachments[2].assetId).toBe('a3')
  })
  it('personnage sans corps → une seule image', () => {
    const r = buildPrompt({ ...base, ingredients: [{ type: 'character', character: sandrine, hasPortrait: true, hasBody: false }] })
    expect(r.attachments).toHaveLength(1)
    expect(r.finalPrompt).not.toContain('(corps)')
  })
  it('texte utilisateur après les blocs, consigne de format en dernière ligne', () => {
    const r = buildPrompt({ ...base, kind: 'image', ratio: '9:16', ingredients: [{ type: 'scene', scene: cour }] })
    expect(r.finalPrompt.indexOf('Elle marche')).toBeGreaterThan(r.finalPrompt.indexOf('Cour de la maison'))
    expect(r.finalPrompt.trim().split('\n').pop()).toBe('Génère une image 9:16')
  })
  it('vidéo 16:9 → consigne vidéo', () => {
    expect(buildPrompt({ ...base, ingredients: [] }).finalPrompt.trim().split('\n').pop()).toBe('Génère une vidéo 16:9')
  })
  it('sans ingrédient → pas d’en-tête', () => {
    const r = buildPrompt({ ...base, ingredients: [] })
    expect(r.finalPrompt).not.toContain('Image 1')
    expect(r.attachments).toEqual([])
  })
  it('texte vide + ingrédients → valide', () => {
    const r = buildPrompt({ ...base, text: '', ingredients: [{ type: 'scene', scene: cour }] })
    expect(r.finalPrompt).toContain('Génère une vidéo 16:9')
  })
  it('asset importé → label fourni', () => {
    const r = buildPrompt({ ...base, ingredients: [{ type: 'asset', asset: { id: 'a9' } as Asset, label: 'photo.png' }] })
    expect(r.finalPrompt).toContain('Image 1 : photo.png')
  })
})
