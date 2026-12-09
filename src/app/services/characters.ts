import type { Repos } from '../../storage/repos'
import type { Character, Ratio } from '../../storage/types'
import type { GenerationService } from './generation-service'

export const BODY_PROMPT = 'Le même personnage en pied, vu de face, corps entier, fond neutre.'

function checkName(name: string): string {
  const n = name.trim()
  if (!n) throw new Error('Donnez un nom au personnage.')
  return n
}

/** Génère le portrait ; le corps suit automatiquement avec le portrait en référence (voir GenerationService). */
export async function createCharacterFromPrompt(
  repos: Repos, service: GenerationService, projectId: string, name: string, prompt: string, ratio: Ratio,
): Promise<Character> {
  const n = checkName(name)
  if (!prompt.trim()) throw new Error('Décrivez le personnage pour générer son portrait.')
  const c = repos.createCharacter(projectId, n)
  try {
    await service.submit({
      projectId, text: prompt, kind: 'image', ratio, ingredients: [],
      target: { characterId: c.id, kind: 'portrait' }, chainBody: { prompt: BODY_PROMPT },
    })
  } catch (e) {
    await repos.trash('character', c.id)
    throw e
  }
  return c
}

export function createCharacterFromAsset(repos: Repos, projectId: string, name: string, assetId: string): Character {
  const c = repos.createCharacter(projectId, checkName(name))
  repos.setCharacterImage(c.id, 'portrait', assetId)
  return repos.getCharacter(c.id)!
}
