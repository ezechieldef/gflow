import { toB64, fromB64 } from '../../messaging/bytes'
import type { AppToSw, GenTask, SwToApp, TaskFile } from '../../messaging/protocol'
import { probeMedia, type MediaInfo } from '../../media/probe'
import { buildPrompt, type Attachment } from '../../prompt/build-prompt'
import { prepareStep } from './storyboards'
import { resolveIngredients } from './ingredients'
import type { Repos } from '../../storage/repos'
import type { Generation, ImageKind, Ingredient, MediaKind, Ratio } from '../../storage/types'

export interface SwBridge {
  send(msg: AppToSw): void
  onMessage(cb: (m: SwToApp) => void | Promise<void>): void
}

export interface SubmitInput {
  projectId: string
  text: string
  kind: MediaKind
  ratio: Ratio
  durationSec?: number
  ingredients: Ingredient[]
  target?: { characterId: string; kind: ImageKind }
  /** Prompt final modifié par l'utilisateur ; envoyé tel quel. */
  finalPromptOverride?: string
  /** Portrait ciblé : une fois réussi, lance le corps avec le portrait en référence. */
  chainBody?: { prompt: string }
}

export interface ServiceOptions {
  probe?: (bytes: Uint8Array, mime: string) => Promise<MediaInfo>
  timeouts?: { image: number; video: number }
  keepTabOpen?: boolean
}

const EXT: Record<string, string> = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm',
}

export class GenerationService {
  paused = false
  private listeners = new Set<() => void>()
  private probe: NonNullable<ServiceOptions['probe']>
  private timeouts: { image: number; video: number }

  constructor(private repos: Repos, private bridge: SwBridge, private opts: ServiceOptions = {}) {
    this.probe = opts.probe ?? probeMedia
    this.timeouts = opts.timeouts ?? { image: 3 * 60_000, video: 15 * 60_000 }
  }

  private startedAt = 0
  private chain: Promise<void> = Promise.resolve()
  private reconciled = false

  start() {
    this.startedAt = Date.now()
    this.bridge.onMessage(m => this.handle(m))
    this.bridge.send({ t: 'claim-pending' })
    this.bridge.send({ t: 'state?' })
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  private changed() { this.listeners.forEach(f => f()) }

  /** Compose le prompt et charge les pièces jointes ; échoue avant toute écriture si un fichier manque. */
  private async compose(text: string, kind: MediaKind, ratio: Ratio, ings: Ingredient[], durationSec?: number) {
    const items = resolveIngredients(this.repos, ings)
    const built = buildPrompt({ text, kind, ratio, durationSec, ingredients: items })
    return { finalPrompt: built.finalPrompt, files: await this.readAttachments(built.attachments) }
  }

  private async readAttachments(attachments: Attachment[]): Promise<TaskFile[]> {
    const taskFiles: TaskFile[] = []
    for (const att of attachments) {
      const asset = this.repos.getAsset(att.assetId)
      const bytes = asset ? await this.repos.readAsset(att.assetId) : null
      if (!asset || !bytes) throw new Error(`Fichier introuvable pour « ${att.label} » : il a été déplacé ou supprimé.`)
      taskFiles.push({ name: asset.path.split('/').pop()!, mime: asset.mime, b64: toB64(bytes) })
    }
    return taskFiles
  }

  async submit(input: SubmitInput): Promise<string> {
    if (!input.text.trim() && input.ingredients.length === 0 && !input.finalPromptOverride?.trim())
      throw new Error('Le prompt est vide : saisissez du texte ou ajoutez un ingrédient.')
    const durationSec = input.kind === 'video' ? input.durationSec : undefined
    const { finalPrompt, files } = await this.compose(input.text, input.kind, input.ratio, input.ingredients, durationSec)
    const g = this.repos.createGeneration({
      projectId: input.projectId, type: input.kind, prompt: input.text,
      finalPrompt: input.finalPromptOverride?.trim() ? input.finalPromptOverride : finalPrompt,
      settings: { ratio: input.ratio, ...(durationSec ? { durationSec } : {}), ...(input.chainBody ? { chainBody: input.chainBody.prompt } : {}) },
      targetCharacterId: input.target?.characterId, targetKind: input.target?.kind,
    }, input.ingredients)
    this.enqueue(g, files)
    this.changed()
    return g.id
  }

  async submitStep(stepId: string, finalPromptOverride?: string) {
    const prepared = prepareStep(this.repos, stepId)
    const { board, step } = prepared
    const files = await this.readAttachments(prepared.attachments)
    if (!this.repos.editing.getStep(stepId) || !this.repos.editing.getStoryboard(board.id)) throw new Error('Étape introuvable.')
    const generation = this.repos.createGeneration({
      projectId: board.projectId, type: 'video', prompt: step.prompt, storyboardStepId: step.id,
      finalPrompt: finalPromptOverride?.trim() ? finalPromptOverride : prepared.finalPrompt,
      settings: { ratio: board.ratio, ...(step.duration ? { durationSec: step.duration } : {}), stepSources: prepared.stepSources },
    }, prepared.ingredients)
    this.enqueue(generation, files)
    this.changed()
    return generation.id
  }

  async retry(id: string): Promise<string> {
    const old = this.repos.getGeneration(id)
    if (!old) throw new Error('Génération introuvable.')
    const ings = this.repos.listIngredients(id)
    const { files } = await this.compose(old.prompt, old.type, old.settings.ratio, ings)
    const g = this.repos.createGeneration({
      projectId: old.projectId, type: old.type, prompt: old.prompt, finalPrompt: old.finalPrompt, settings: old.settings,
      targetCharacterId: old.targetCharacterId ?? undefined, targetKind: old.targetKind ?? undefined,
      storyboardStepId: this.repos.getGeneration(id)?.storyboardStepId ?? undefined,
    }, ings)
    this.enqueue(g, files)
    this.changed()
    return g.id
  }

  private enqueue(g: Generation, files: TaskFile[]) {
    const task: GenTask = {
      generationId: g.id, kind: g.type, prompt: g.finalPrompt, ratio: g.settings.ratio, files,
      timeoutMs: this.timeouts[g.type], keepTabOpen: this.opts.keepTabOpen ?? false,
      temporaryChat: this.repos.temporaryChat, accountIndex: this.repos.geminiAccount,
    }
    this.bridge.send({ t: 'enqueue', task })
  }

  cancel(id: string) { this.bridge.send({ t: 'cancel', generationId: id }) }
  resume() { this.bridge.send({ t: 'resume' }) }

  /** Les messages du service worker sont traités l'un après l'autre (résultats en attente avant l'état). */
  handle(m: SwToApp): Promise<void> {
    const run = this.chain.then(() => this.process(m))
    this.chain = run.catch(() => {})
    return run
  }

  /** Au premier état reçu : une génération d'une session précédente que la file ignore ne finira jamais. */
  private reconcile(known: Set<string>) {
    if (this.reconciled) return
    this.reconciled = true
    for (const g of this.repos.listUnfinishedGenerations()) {
      if (g.createdAt >= this.startedAt || known.has(g.id)) continue
      this.repos.updateGeneration(g.id, { status: 'échec', error: "Génération interrompue : l'extension a été redémarrée avant la fin. Relancez-la.", finishedAt: Date.now() })
    }
  }

  private async process(m: SwToApp): Promise<void> {
    if (m.t === 'state') {
      this.reconcile(new Set([...(m.current ? [m.current] : []), ...m.queued]))
      this.paused = m.paused
      for (const id of [m.current, ...m.queued]) {
        const g = id ? this.repos.getGeneration(id) : null
        if (!g) continue
        const status = id === m.current ? 'en_cours' : 'en_attente'
        if (g.status !== status) this.repos.updateGeneration(g.id, { status, ...(status === 'en_cours' ? { startedAt: Date.now() } : {}) })
      }
      this.changed()
      return
    }
    const g = this.repos.getGeneration(m.generationId)
    if (g && g.status !== 'terminée') {
      if (!m.ok) {
        this.repos.updateGeneration(g.id, {
          status: m.code === 'annulée' ? 'annulée' : 'échec', error: m.message, finishedAt: Date.now(),
        })
      } else {
        await this.store(g, m.mime, fromB64(m.b64), m.geminiUrl)
      }
    }
    this.bridge.send({ t: 'ack', generationId: m.generationId })
    this.changed()
  }

  private async store(g: Generation, mime: string, bytes: Uint8Array, geminiUrl?: string) {
    const ext = EXT[mime] ?? (g.type === 'image' ? 'png' : 'mp4')
    const info = await this.probe(bytes, mime)
    const target = g.targetCharacterId && g.targetKind && this.repos.getCharacter(g.targetCharacterId) ? g : null
    const n = target ? this.repos.nextImageIndex(g.targetCharacterId!, g.targetKind!) : 0
    const asset = await this.repos.addAsset({
      projectId: g.projectId, type: g.type, mime, origin: 'generation', ext,
      width: info.width, height: info.height, duration: info.durationSec,
      ...(target ? { folder: `characters/${g.targetCharacterId}`, fileName: `${g.targetKind}-${n}.${ext}` } : {}),
    }, bytes)
    if (target) this.repos.setCharacterImage(g.targetCharacterId!, g.targetKind!, asset.id)
    this.repos.updateGeneration(g.id, {
      status: 'terminée', assetId: asset.id, error: null, finishedAt: Date.now(), geminiUrl: geminiUrl ?? null,
    })
    const stepId = this.repos.getGeneration(g.id)?.storyboardStepId
    if (stepId && g.type === 'video' && this.repos.editing.getStep(stepId)) this.repos.editing.retainTake(stepId, g.id)
    if (target && g.targetKind === 'portrait' && typeof g.settings.chainBody === 'string') {
      try {
        await this.submit({
          projectId: g.projectId, text: g.settings.chainBody, kind: 'image', ratio: g.settings.ratio,
          ingredients: [{ type: 'asset', refId: asset.id }], target: { characterId: g.targetCharacterId!, kind: 'body' },
        })
      } catch (e) {
        console.error('Corps non lancé après le portrait :', e)
      }
    }
  }
}
