import type { Asset, Character, MediaKind, Ratio } from '../storage/types'

export interface PromptInput {
  text: string
  kind: MediaKind
  ratio: Ratio
  durationSec?: number
  ingredients: (
    | { type: 'character'; character: Character; hasPortrait: boolean; hasBody: boolean }
    | { type: 'asset'; asset: Asset; label: string }
  )[]
}

export interface Attachment { assetId: string; label: string; kind?: MediaKind }

export function buildPrompt(input: PromptInput): { finalPrompt: string; attachments: Attachment[] } {
  const attachments: Attachment[] = []
  const details: string[] = []

  for (const ing of input.ingredients) {
    if (ing.type === 'character') {
      const c = ing.character
      if (ing.hasPortrait && c.portraitAssetId) attachments.push({ assetId: c.portraitAssetId, label: `${c.name} (portrait)` })
      if (ing.hasBody && c.bodyAssetId) attachments.push({ assetId: c.bodyAssetId, label: `${c.name} (corps)` })
      const parts = [`Personnage ${c.name}`]
      if (c.infos.trim()) parts.push(c.infos.trim())
      if (c.voice.trim()) parts.push(`Voix : ${c.voice.trim()}`)
      details.push(parts.join(' — '))
    } else {
      attachments.push({ assetId: ing.asset.id, label: ing.label, ...(ing.asset.type === 'video' ? { kind: 'video' } : {}) })
    }
  }

  const blocks: string[] = []
  if (attachments.length)
    blocks.push(attachments.map((a, i) => `${a.kind === 'video' ? 'Vidéo' : 'Image'} ${i + 1} : ${a.label}.`).join(' '))
  blocks.push(...details)
  if (input.text.trim()) blocks.push(input.text.trim())
  blocks.push(`Génère ${input.kind === 'image' ? 'une image' : 'une vidéo'} ${input.ratio}`)

  if (input.kind === 'video' && input.durationSec) blocks.push(`Durée souhaitée : ${input.durationSec} secondes.`)

  return { finalPrompt: blocks.join('\n\n'), attachments }
}
