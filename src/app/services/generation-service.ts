import { toB64, fromB64 } from '../../messaging/bytes'
import type { AppToSw, GenTask, SwToApp, TaskFile } from '../../messaging/protocol'
import { probeMedia, type MediaInfo } from '../../media/probe'
import { buildPrompt, type PromptInput } from '../../prompt/build-prompt'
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
  ingredients: Ingredient[]
  target?: { characterId: string; kind: ImageKind }
  /** Prompt final modifié par l'utilisateur ; envoyé tel quel. */
  finalPromptOverride?: string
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

  start() {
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
  private async compose(projectId: string, text: string, kind: MediaKind, ratio: Ratio, ings: Ingredient[]) {
    const items: PromptInput['ingredients'] = []
    for (const ing of ings) {
      if (ing.type === 'character') {
        const c = this.repos.getCharacter(ing.refId)
        if (!c) throw new Error('Personnage introuvable.')
        items.push({ type: 'character', character: c, hasPortrait: !!c.portraitAssetId, hasBody: !!c.bodyAssetId })
      } else if (ing.type === 'scene') {
        const s = this.repos.getScene(ing.refId)
        if (!s) throw new Error('Scène introuvable.')
        items.push({ type: 'scene', scene: s })
      } else {
        const a = this.repos.getAsset(ing.refId)
        if (!a) throw new Error('Fichier importé introuvable.')
        items.push({ type: 'asset', asset: a, label: a.path.split('/').pop()! })
      }
    }
    const built = buildPrompt({ text, kind, ratio, ingredients: items })
    const taskFiles: TaskFile[] = []
    for (const att of built.attachments) {
      const asset = this.repos.getAsset(att.assetId)
      const bytes = asset ? await this.repos.readAsset(att.assetId) : null
      if (!asset || !bytes) throw new Error(`Fichier introuvable pour « ${att.label} » : il a été déplacé ou supprimé.`)
      taskFiles.push({ name: asset.path.split('/').pop()!, mime: asset.mime, b64: toB64(bytes) })
    }
    return { finalPrompt: built.finalPrompt, files: taskFiles }
  }

  async submit(input: SubmitInput): Promise<string> {
    if (!input.text.trim() && input.ingredients.length === 0 && !input.finalPromptOverride?.trim())
      throw new Error('Le prompt est vide : saisissez du texte ou ajoutez un ingrédient.')
    const { finalPrompt, files } = await this.compose(input.projectId, input.text, input.kind, input.ratio, input.ingredients)
    const g = this.repos.createGeneration({
      projectId: input.projectId, type: input.kind, prompt: input.text,
      finalPrompt: input.finalPromptOverride?.trim() ? input.finalPromptOverride : finalPrompt,
      settings: { ratio: input.ratio },
      targetCharacterId: input.target?.characterId, targetKind: input.target?.kind,
    }, input.ingredients)
    this.enqueue(g, files)
    this.changed()
    return g.id
  }

  async retry(id: string): Promise<string> {
    const old = this.repos.getGeneration(id)
    if (!old) throw new Error('Génération introuvable.')
    const ings = this.repos.listIngredients(id)
    const { files } = await this.compose(old.projectId, old.prompt, old.type, old.settings.ratio, ings)
    const g = this.repos.createGeneration({
      projectId: old.projectId, type: old.type, prompt: old.prompt, finalPrompt: old.finalPrompt, settings: old.settings,
      targetCharacterId: old.targetCharacterId ?? undefined, targetKind: old.targetKind ?? undefined,
    }, ings)
    this.enqueue(g, files)
    this.changed()
    return g.id
  }

  private enqueue(g: Generation, files: TaskFile[]) {
    const task: GenTask = {
      generationId: g.id, kind: g.type, prompt: g.finalPrompt, ratio: g.settings.ratio, files,
      timeoutMs: this.timeouts[g.type], keepTabOpen: this.opts.keepTabOpen ?? false,
    }
    this.bridge.send({ t: 'enqueue', task })
  }

  cancel(id: string) { this.bridge.send({ t: 'cancel', generationId: id }) }
  resume() { this.bridge.send({ t: 'resume' }) }

  async handle(m: SwToApp): Promise<void> {
    if (m.t === 'state') {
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
  }
}
