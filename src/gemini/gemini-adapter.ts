/**
 * Seul module qui connaît le DOM de gemini.google.com.
 * Quand Gemini change son interface, ne modifier que SELECTORS et TEXTS ci-dessous
 * (voir docs/gemini-selectors.md pour le relevé et la procédure de vérification).
 */
import type { MediaKind } from '../storage/types'

export const SELECTORS = {
  input: ['rich-textarea .ql-editor', 'div[contenteditable="true"][role="textbox"]', 'div[contenteditable="true"]'],
  send: ['button.send-button', 'button[aria-label*="Envoyer"]', 'button[aria-label*="Send"]'],
  fileInput: ['input[type="file"]'],
  uploadMenu: ['button[aria-label*="Importer"]', 'button[aria-label*="Upload"]', 'button[aria-label*="Ajouter"]', 'button[aria-label*="Add"]'],
  uploadItem: ['[role="menuitem"]', 'button'],
  modeCandidates: ['button', '[role="menuitem"]', '[role="option"]', 'mat-chip', '.chip'],
  toolsMenu: ['button[aria-label*="Outils"]', 'button[aria-label*="Tools"]'],
  response: ['model-response', 'message-content', '.model-response-text'],
  image: ['generated-image img', 'single-image img', 'img.image', 'img[src*="googleusercontent"]'],
  video: ['video[src]', 'video source[src]', 'video'],
}

export const TEXTS = {
  uploadItem: /fichiers?|files?/i,
  mode: { image: /cr[ée]er des images|create images?|image/i, video: /cr[ée]er des vid[ée]os|create videos?|vid[ée]o|veo/i },
  refusal: [/je ne peux pas/i, /je ne suis pas en mesure/i, /impossible de (g[ée]n[ée]rer|cr[ée]er)/i, /can(?:'|’)?t (help|generate|create)/i, /unable to (generate|create)/i],
  quota: [/atteint (votre|la) limite/i, /limite (quotidienne|de g[ée]n[ée]ration)/i, /quota/i, /reached (your|the) (daily )?limit/i, /try again (later|tomorrow)/i, /r[ée]essayer (plus tard|demain)/i],
}

export class AdapterError extends Error {
  constructor(public code: 'refus' | 'quota' | 'interface', message: string, public step: string) {
    super(message)
  }
}

export type Outcome =
  | { ok: true; media: { url: string } }
  | { ok: false; code: 'refus' | 'quota' | 'interface'; message: string }

export interface AdapterOptions { pollMs?: number; humanDelay?: () => Promise<void> }

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms))
const defaultHumanDelay = () => sleep(300 + Math.random() * 600)

export function createGeminiAdapter(doc: Document, opts: AdapterOptions = {}) {
  const pollMs = opts.pollMs ?? 1000
  const human = opts.humanDelay ?? defaultHumanDelay

  const find = <T extends Element = HTMLElement>(sels: string[], root: ParentNode = doc): T | null => {
    for (const s of sels) {
      const el = root.querySelector<T>(s)
      if (el) return el
    }
    return null
  }
  const findAll = (sels: string[]) => sels.flatMap(s => [...doc.querySelectorAll<HTMLElement>(s)])
  const textOf = (el: Element) => (el.textContent ?? '').trim()

  async function waitFor<T>(fn: () => T | null | undefined | false, timeoutMs: number): Promise<T | null> {
    const end = Date.now() + timeoutMs
    for (;;) {
      const v = fn()
      if (v) return v
      if (Date.now() >= end) return null
      await sleep(pollMs)
    }
  }

  function responseText(): string {
    const rs = findAll(SELECTORS.response)
    return rs.map(textOf).join('\n')
  }

  return {
    async waitUntilReady(timeoutMs: number): Promise<void> {
      const el = await waitFor(() => find(SELECTORS.input), timeoutMs)
      if (!el) throw new AdapterError('interface', 'Interface Gemini non reconnue : champ de saisie introuvable.', 'waitUntilReady')
    },

    /** Meilleur effort : renvoie false si aucun contrôle de mode n'a été trouvé (le prompt porte déjà la consigne). */
    async selectMode(kind: MediaKind): Promise<boolean> {
      const re = TEXTS.mode[kind]
      const search = () => findAll(SELECTORS.modeCandidates).find(el => el.children.length <= 3 && re.test(textOf(el)) && !find(SELECTORS.input, el))
      let el = search()
      if (!el) {
        const tools = find(SELECTORS.toolsMenu)
        if (tools) {
          tools.click()
          await human()
          el = search()
        }
      }
      if (!el) return false
      el.click()
      await human()
      return true
    },

    async attachFiles(files: File[]): Promise<void> {
      if (files.length === 0) return
      let input = find<HTMLInputElement>(SELECTORS.fileInput)
      if (!input) {
        find(SELECTORS.uploadMenu)?.click()
        await human()
        findAll(SELECTORS.uploadItem).find(e => TEXTS.uploadItem.test(textOf(e)))?.click()
        input = await waitFor(() => find<HTMLInputElement>(SELECTORS.fileInput), 3000)
      }
      if (!input) throw new AdapterError('interface', 'Interface Gemini non reconnue : import de fichiers introuvable.', 'attachFiles')
      const dt = new DataTransfer()
      files.forEach(f => dt.items.add(f))
      input.files = dt.files
      input.dispatchEvent(new Event('change', { bubbles: true }))
      await human()
    },

    async typePrompt(text: string): Promise<void> {
      const ed = find(SELECTORS.input)
      if (!ed) throw new AdapterError('interface', 'Interface Gemini non reconnue : champ de saisie introuvable.', 'typePrompt')
      ed.focus()
      if (ed instanceof HTMLTextAreaElement || ed instanceof HTMLInputElement) {
        ed.value = text
      } else {
        ed.replaceChildren(...text.split('\n').map(line => {
          const p = doc.createElement('p')
          p.textContent = line
          return p
        }))
      }
      ed.dispatchEvent(new Event('input', { bubbles: true }))
      await human()
    },

    async send(): Promise<void> {
      const btn = await waitFor(() => {
        const b = find<HTMLButtonElement>(SELECTORS.send)
        return b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' ? b : null
      }, 5000)
      if (!btn) throw new AdapterError('interface', 'Interface Gemini non reconnue : bouton d’envoi introuvable ou inactif.', 'send')
      btn.click()
      await human()
    },

    async awaitOutcome(kind: MediaKind, timeoutMs: number): Promise<Outcome> {
      const probe = (): Outcome | null => {
        const sels = kind === 'image' ? SELECTORS.image : SELECTORS.video
        for (const s of sels) {
          const el = doc.querySelector<HTMLElement>(s)
          const url = el && ((el as HTMLImageElement | HTMLVideoElement).currentSrc || el.getAttribute('src'))
          if (url) return { ok: true, media: { url } }
        }
        const text = responseText()
        const quota = TEXTS.quota.find(r => r.test(text))
        if (quota) return { ok: false, code: 'quota', message: 'Quota Gemini atteint.' }
        if (TEXTS.refusal.some(r => r.test(text)))
          return { ok: false, code: 'refus', message: `Gemini a refusé : ${text.slice(0, 200)}` }
        return null
      }
      const r = await waitFor(probe, timeoutMs)
      return r ?? { ok: false, code: 'interface', message: 'Aucun résultat reconnu avant la fin du délai (interface Gemini non reconnue ?).' }
    },

    async fetchMedia(media: { url: string }): Promise<{ mime: string; bytes: Uint8Array }> {
      const res = await fetch(media.url, { credentials: 'include' })
      if (!res.ok) throw new AdapterError('interface', `Téléchargement du média impossible (HTTP ${res.status}).`, 'fetchMedia')
      const blob = await res.blob()
      return { mime: blob.type || 'application/octet-stream', bytes: new Uint8Array(await blob.arrayBuffer()) }
    },

    conversationUrl(): string | null {
      return /\/app\/[A-Za-z0-9]+/.test(doc.location?.pathname ?? '') ? doc.location.href : null
    },
  }
}

export type GeminiAdapter = ReturnType<typeof createGeminiAdapter>
