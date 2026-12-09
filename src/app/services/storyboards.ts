import type { Repos } from '../../storage/repos'
import type { Ingredient, StepDraft, StepIngredient, StoryboardStep } from '../../storage/types'
import { buildPrompt } from '../../prompt/build-prompt'
import { ensureVideoDuration } from './video-duration'
import { resolveIngredients } from './ingredients'

const MAX_INGREDIENTS = 10
const normalizeName = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase()
const ingredientTypes = { P: 'character', V: 'step', IM: 'image', VM: 'video' } as const
const fields = new Set(['step', 'name', 'ingredients', 'prompt', 'duration'])

interface ImportReport { steps: StepDraft[]; errors: string[]; missing: string[] }

export function validateStoryboardJson(text: string, repos: Repos, projectId: string): ImportReport {
  const report: ImportReport = { steps: [], errors: [], missing: [] }
  let json: unknown
  try { json = JSON.parse(text) } catch {
    report.errors.push('Le fichier ne contient pas de JSON valide.')
    return report
  }
  if (!Array.isArray(json)) {
    report.errors.push('Le JSON doit contenir un tableau d’étapes.')
    return report
  }

  const numbers = new Set<number>()
  const drafts: { number: number; draft: StepDraft }[] = []
  const characters = repos.listCharacters(projectId)
  const assets = new Map(repos.listAssets(projectId).map(asset => [asset.id, asset]))
  json.forEach((raw, index) => {
    const location = `Entrée ${index + 1}`
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      report.errors.push(`${location} : un objet est attendu.`)
      return
    }
    const number = raw.step
    if (!Number.isSafeInteger(number) || number < 1) {
      report.errors.push(`${location} : « step » doit être un entier positif.`)
      return
    }
    const where = `Étape ${number}`
    if (numbers.has(number)) report.errors.push(`${where} : numéro en double.`)
    numbers.add(number)
    for (const key of Object.keys(raw)) if (!fields.has(key)) report.errors.push(`${where} : champ inconnu « ${key} ».`)
    if ('name' in raw && typeof raw.name !== 'string') report.errors.push(`${where} : « name » doit être un texte.`)
    if (typeof raw.prompt !== 'string') report.errors.push(`${where} : « prompt » doit être un texte.`)
    if ('duration' in raw && (!Number.isSafeInteger(raw.duration) || raw.duration <= 0)) {
      report.errors.push(`${where} : « duration » doit être un entier positif.`)
    }

    const ingredients: StepIngredient[] = []
    if ('ingredients' in raw && !Array.isArray(raw.ingredients)) {
      report.errors.push(`${where} : « ingredients » doit être un tableau.`)
    } else if (Array.isArray(raw.ingredients)) {
      if (raw.ingredients.length > MAX_INGREDIENTS) report.errors.push(`${where} : 10 ingrédients au maximum.`)
      raw.ingredients.forEach((token: unknown, slot: number) => {
        const ing = `${where}, ingrédient ${slot + 1}`
        const match = typeof token === 'string' ? /^(P|V|IM|VM)@(.+)$/.exec(token.trim()) : null
        const value = match?.[2].trim()
        if (!match || !value) {
          report.errors.push(`${ing} : jeton inconnu.`)
          return
        }
        const type = ingredientTypes[match[1] as keyof typeof ingredientTypes]
        let refId: string | null = null
        if (type === 'step') {
          if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) {
            report.errors.push(`${ing} : un numéro d’étape est attendu après V@.`)
          } else refId = String(Number(value))
        } else if (type === 'character') {
          const name = normalizeName(value.replace(/^\{(.+)\}$/, '$1'))
          const matches = characters.filter(character => normalizeName(character.name) === name)
          if (matches.length === 1) refId = matches[0].id
          else report.missing.push(`${ing} : personnage « ${value} » ${matches.length ? 'ambigu' : 'introuvable'}.`)
        } else if (assets.get(value)?.type === type) refId = value
        else report.missing.push(`${ing} : média « ${value} » introuvable ou de type incompatible.`)
        ingredients.push({ type, refId })
      })
    }
    if (typeof raw.prompt === 'string' && !raw.prompt.trim() && !ingredients.length) {
      report.errors.push(`${where} : saisissez un prompt ou ajoutez un ingrédient.`)
    }
    drafts.push({ number, draft: {
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : `Étape ${number}`,
      prompt: typeof raw.prompt === 'string' ? raw.prompt : '',
      duration: typeof raw.duration === 'number' ? raw.duration : null,
      ingredients,
    } })
  })
  drafts.sort((a, b) => a.number - b.number)
  const positions = new Map(drafts.map((entry, index) => [entry.number, index + 1]))
  for (const { number, draft } of drafts) {
    draft.ingredients.forEach((item, index) => {
      if (item.type !== 'step' || !item.refId) return
      const source = Number(item.refId)
      if (source >= number || !positions.has(source)) {
        report.errors.push(`Étape ${number}, ingrédient ${index + 1} : V@${source} doit viser une étape précédente existante.`)
      } else item.refId = String(positions.get(source))
    })
  }
  report.steps = drafts.map(entry => entry.draft)
  return report
}

export function exportStoryboardJson(repos: Repos, storyboardId: string): string {
  const steps = repos.editing.listSteps(storyboardId)
  const positions = new Map(steps.map(step => [step.id, step.position]))
  const tokens = ({ type, refId }: StepIngredient): string[] => {
    if (!refId) return []
    if (type === 'step') return positions.has(refId) ? [`V@${positions.get(refId)}`] : []
    if (type === 'character') {
      const character = repos.getCharacter(refId)
      return character ? [`P@${character.name}`] : []
    }
    return repos.getAsset(refId)?.type === type ? [`${type === 'image' ? 'IM' : 'VM'}@${refId}`] : []
  }
  return JSON.stringify(steps.map(step => ({
    step: step.position, name: step.name, ingredients: step.ingredients.flatMap(tokens), prompt: step.prompt,
    ...(step.duration === null ? {} : { duration: step.duration }),
  })), null, 2)
}

export function prepareStep(repos: Repos, stepId: string) {
  const step = repos.editing.getStep(stepId)
  const board = step && repos.editing.getStoryboard(step.storyboardId)
  if (!step || !board) throw new Error('Étape introuvable.')
  if (step.ingredients.length > MAX_INGREDIENTS) throw new Error('Une étape accepte 10 ingrédients au maximum.')
  if (!step.prompt.trim() && !step.ingredients.length) throw new Error('Saisissez un prompt ou ajoutez un ingrédient.')

  const stepSources: Record<string, string> = {}
  const labels: (string | undefined)[] = []
  const ingredients = step.ingredients.map((item, index): Ingredient => {
    if (!item.refId) throw new Error(`Ingrédient ${index + 1} à compléter.`)
    if (item.type === 'step') {
      const source = repos.editing.getStep(item.refId)
      if (!source || source.storyboardId !== board.id || source.position >= step.position) {
        throw new Error('La vidéo référencée doit provenir d’une étape précédente.')
      }
      const asset = repos.editing.retainedAsset(source)
      if (!asset) throw new Error(`L’étape ${source.position} « ${source.name} » n’a pas de prise retenue.`)
      labels[index] = `sortie de l’étape ${source.position} « ${source.name} »`
      stepSources[source.id] = asset.id
      return { type: 'asset', refId: asset.id }
    }
    if (item.type === 'character') {
      if (repos.getCharacter(item.refId)?.projectId !== board.projectId) throw new Error(`Personnage de l’ingrédient ${index + 1} introuvable.`)
      return { type: 'character', refId: item.refId }
    }
    const asset = repos.getAsset(item.refId)
    if (asset?.type !== item.type || asset.projectId !== board.projectId) throw new Error(`Média de l’ingrédient ${index + 1} introuvable.`)
    return { type: 'asset', refId: asset.id }
  })
  const durationSec = step.duration ?? undefined
  const built = buildPrompt({
    text: step.prompt, kind: 'video', ratio: board.ratio, durationSec,
    ingredients: resolveIngredients(repos, ingredients, labels),
  })
  if (built.attachments.length > MAX_INGREDIENTS) throw new Error('Une étape peut joindre 10 fichiers au maximum. Un personnage peut joindre deux images.')
  return { board, step, ingredients, stepSources, ...built }
}

export function stepNeedsReview(repos: Repos, step: StoryboardStep): boolean {
  if (!step.retainedGenerationId) return false
  const take = repos.getGeneration(step.retainedGenerationId)
  if (!take) return false
  const snapshot = take.settings.stepSources
  if (!snapshot || typeof snapshot !== 'object') return false
  const recorded = new Set(repos.listIngredients(take.id).filter(item => item.type === 'asset').map(item => item.refId))
  const previous = Object.entries(snapshot).filter(([, asset]) => typeof asset === 'string' && recorded.has(asset))
  if (previous.some(([sourceId, asset]) => {
    const source = repos.editing.getStep(sourceId)
    return !source || repos.editing.retainedAsset(source)?.id !== asset
  })) return true
  const previousIds = new Set(previous.map(([id]) => id))
  return step.ingredients.some(item => item.type === 'step' && (!item.refId || !previousIds.has(item.refId)))
}

export async function montageFromStoryboard(repos: Repos, storyboardId: string) {
  const board = repos.editing.getStoryboard(storyboardId)
  if (!board) throw new Error('Storyboard introuvable.')
  const assets: string[] = []
  const skipped: string[] = []
  for (const step of repos.editing.listSteps(board.id)) {
    const asset = repos.editing.retainedAsset(step)
    if (!asset) { skipped.push(`${step.position}. ${step.name}`); continue }
    try {
      await ensureVideoDuration(repos, asset.id)
      assets.push(asset.id)
    } catch {
      skipped.push(`${step.position}. ${step.name} (durée inconnue ou fichier introuvable)`)
    }
  }
  if (!repos.editing.getStoryboard(board.id)) throw new Error('Storyboard introuvable.')
  const id = repos.editing.createMontage(board.projectId, board.name, board.ratio, board.id, assets)
  return { id, skipped }
}
