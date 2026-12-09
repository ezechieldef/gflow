import type { PromptInput } from '../../prompt/build-prompt'
import type { Repos } from '../../storage/repos'
import type { Ingredient } from '../../storage/types'

export function resolveIngredients(repos: Repos, ings: Ingredient[], labels: (string | undefined)[] = []): PromptInput['ingredients'] {
  return ings.map((ing, index) => {
    if (ing.type === 'character') {
      const c = repos.getCharacter(ing.refId)
      if (!c) throw new Error('Personnage introuvable.')
      return { type: 'character', character: c, hasPortrait: !!c.portraitAssetId, hasBody: !!c.bodyAssetId } as const
    }
    const a = repos.getAsset(ing.refId)
    if (!a) throw new Error('Fichier importé introuvable.')
    return { type: 'asset', asset: a, label: labels[index] ?? a.path.split('/').pop()! } as const
  })
}
