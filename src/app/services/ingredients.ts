import type { PromptInput } from '../../prompt/build-prompt'
import type { Repos } from '../../storage/repos'
import type { Ingredient } from '../../storage/types'

export function resolveIngredients(repos: Repos, ings: Ingredient[]): PromptInput['ingredients'] {
  return ings.map(ing => {
    if (ing.type === 'character') {
      const c = repos.getCharacter(ing.refId)
      if (!c) throw new Error('Personnage introuvable.')
      return { type: 'character', character: c, hasPortrait: !!c.portraitAssetId, hasBody: !!c.bodyAssetId } as const
    }
    if (ing.type === 'scene') {
      const s = repos.getScene(ing.refId)
      if (!s) throw new Error('Scène introuvable.')
      return { type: 'scene', scene: s } as const
    }
    const a = repos.getAsset(ing.refId)
    if (!a) throw new Error('Fichier importé introuvable.')
    return { type: 'asset', asset: a, label: a.path.split('/').pop()! } as const
  })
}
