import type { Usage } from '../../storage/types'

const labels = { character: 'Personnage', generation: 'Génération', storyboard: 'Storyboard', montage: 'Montage' } as const

export function assetTrashMessage(usages: Usage[], fallback: string) {
  if (!usages.length) return fallback
  const list = usages.map(usage => `• ${labels[usage.kind]} « ${usage.name} »`).join('\n')
  return `Ce fichier est encore utilisé par :\n${list}\n\nLe déplacer quand même dans la corbeille ?`
}
