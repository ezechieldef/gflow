/**
 * Seul module qui connaît le DOM de gemini.google.com.
 * Quand Gemini change son interface, ne modifier que SELECTORS et TEXTS ci-dessous
 * (voir docs/gemini-selectors.md pour le relevé et la procédure de vérification).
 */
import type { MediaKind, Ratio } from '../storage/types'

export const SELECTORS = {
  // Relevé du 2026-12-09 sur gemini.google.com (interface « Neon », FR) ; les classes CSS sont obfusquées, on s'appuie sur data-test-id / aria-label / rôles.
  input: ['[data-test-id="prompt-input"]', 'div[role="textbox"][contenteditable="true"]', 'rich-textarea .ql-editor', 'div[contenteditable="true"]'],
  send: ['[data-test-id="send-button"]', 'button[aria-label="Envoyer un message"]', 'button[aria-label*="Envoyer"]', 'button[aria-label*="Send"]'],
  // Plusieurs <input type=file> cachés existent ; on choisit celui qui accepte plusieurs fichiers de tout type (voir pickFileInput).
  fileInput: ['input[type="file"]'],
  plusMenu: ['button[aria-label*="menu de saisie"]', 'button[aria-label*="Ouvrir le menu"]'],
  menuItems: ['[role="menuitem"]', '[role="menuitemcheckbox"]'],
  response: ['[data-test-id="model-response"]'],
  image: ['[data-test-id="model-response"] img[src*="gg-dl"]', '[data-test-id="model-response"] img[src*="googleusercontent"]'],
  video: ['[data-test-id="model-response"] video'],
}

/** Noms d'icônes (ligatures Material) de la barre d'actions, collés en fin de texte de la réponse. */
export const TRAILING_ICONS = /(?:thumb_up|thumb_down|refresh|content_copy|more_horiz|volume_up|share|edit)+\s*$/

/** Sélecteur de format affiché sous le champ de saisie une fois le mode image/vidéo choisi (relevé vidéo du 2026-12-10 : pastille « Paysage ▲ » → menu « Format » : « Paysage (16:9) », « Portrait (9:16) »). */
export const RATIO_UI = {
  menuOptions: '[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"], [role="option"]',
  // Vidéo : la pastille porte l'orientation courante (Paysage / Portrait).
  videoTrigger: /paysage|portrait|landscape/i,
  video: { '16:9': /paysage|landscape|(^|\D)16\s*:\s*9(\D|$)/i, '9:16': /portrait|(^|\D)9\s*:\s*16(\D|$)/i },
  // Image : pastille « Format » (liste 1:1, 9:16, 3:4, 4:3, 16:9) — non relevée en détail.
  imageTrigger: /^\s*format\b/i,
}

export const TEXTS = {
  // Libellé du bouton « Discussion temporaire » — NON relevé sur la page réelle : candidats FR/EN (voir docs/gemini-selectors.md).
  temporaryChat: /discussion temporaire|chat temporaire|temporary chat/i,
  uploadItem: /importer des fichiers|upload files?/i,
  mode: { image: /cr[ée]e[rz] des images|create images?/i, video: /cr[ée]e[rz] des vid[ée]os|create videos?/i },
  // Refus relevé : « Je ne peux pas créer ce type de vidéo. Puis-je vous aider avec autre chose ? »
  refusal: [/je ne peux pas/i, /je ne suis pas en mesure/i, /impossible de (g[ée]n[ée]rer|cr[ée]er)/i, /can(?:'|’)?t (help|generate|create)/i, /unable to (generate|create)/i],
  // Quota : texte NON relevé (aucun quota atteint pendant le relevé) — candidats.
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

export interface AdapterOptions { pollMs?: number; humanDelay?: () => Promise<void>; menuWaitMs?: number }

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms))
const defaultHumanDelay = () => sleep(300 + Math.random() * 600)

/** Saisie « comme un humain » (l'éditeur de Gemini ne réagit pas aux simples modifications du DOM). */
function insertViaExecCommand(doc: Document, ed: HTMLElement, text: string): boolean {
  if (typeof doc.execCommand !== 'function') return false
  try {
    doc.execCommand('selectAll')
    doc.execCommand('delete')
    const lines = text.split('\n')
    for (let i = 0; i < lines.length; i++) {
      if (i > 0) doc.execCommand('insertParagraph')
      if (lines[i]) doc.execCommand('insertText', false, lines[i])
    }
    return (ed.textContent ?? '').trim().length > 0
  } catch {
    return false
  }
}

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

    /**
     * Active « Discussion temporaire » (meilleur effort : false si le bouton est introuvable, la génération continue alors en discussion normale).
     * Déjà actif (aria-pressed / aria-checked) → rien à faire.
     */
    async enableTemporaryChat(): Promise<boolean> {
      const candidates = () => [...doc.querySelectorAll<HTMLElement>('button, a, [role="button"], [role="menuitem"], [role="menuitemcheckbox"], [role="switch"]')]
        .filter(el => TEXTS.temporaryChat.test(`${el.getAttribute('aria-label') ?? ''} ${el.getAttribute('mattooltip') ?? ''} ${textOf(el)}`))
      const el = await waitFor(() => candidates()[0], opts.menuWaitMs ?? 2000)
      if (!el) return false
      const on = (e: HTMLElement) => e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-checked') === 'true'
      if (on(el)) return true
      el.click()
      await human()
      // Le composer peut être recréé après le basculement : on attend que le champ de saisie revienne.
      await waitFor(() => find(SELECTORS.input), 5000)
      return true
    },

    /** Ouvre le menu « + » et coche l'outil image/vidéo. Meilleur effort : false si introuvable (le prompt porte déjà la consigne). */
    async selectMode(kind: MediaKind): Promise<boolean> {
      const re = TEXTS.mode[kind]
      const search = () => findAll(SELECTORS.menuItems).find(el => re.test(textOf(el)))
      let el: HTMLElement | null | undefined = search()
      if (!el) {
        find(SELECTORS.plusMenu)?.click()
        await human()
        el = await waitFor(search, opts.menuWaitMs ?? 2000)
      }
      if (!el) return false
      if (el.getAttribute('aria-checked') !== 'true') el.click()
      await human()
      return true
    },

    /**
     * Choisit le format dans le sélecteur de Gemini (le préciser dans le prompt ne suffit pas pour les vidéos).
     * Renvoie false si la pastille ou l'option est introuvable ; true si le format est choisi ou déjà actif.
     */
    async selectRatio(kind: MediaKind, ratio: Ratio): Promise<boolean> {
      const optionRe = kind === 'video'
        ? (RATIO_UI.video as Record<string, RegExp>)[ratio]
        : new RegExp(`(^|\\D)${ratio.replace(':', '\\s*:\\s*')}(\\D|$)`)
      if (!optionRe) return false
      const triggerRe = kind === 'video' ? RATIO_UI.videoTrigger : RATIO_UI.imageTrigger
      const label = (el: Element) => `${el.getAttribute('aria-label') ?? ''} ${textOf(el)}`.trim()
      const isMenuOption = (el: Element) => el.matches(RATIO_UI.menuOptions)
      const shown = (el: Element) => !el.closest('[hidden], [aria-hidden="true"]')
      // Repli sans rôle ARIA : éléments les plus profonds dont le court texte (noms d'icônes collés inclus) correspond.
      const byText = (re: RegExp, skip?: Element) => {
        const hits = [...doc.body.querySelectorAll<HTMLElement>('*')].filter(el => {
          if (!shown(el) || el === skip || skip?.contains(el) || el.contains(skip ?? null) || ['SCRIPT', 'STYLE', 'TEXTAREA'].includes(el.tagName)) return false
          const t = (el.textContent ?? '').replace(/\s+/g, ' ').trim()
          return t.length > 0 && t.length <= 40 && re.test(t)
        })
        return hits.filter(el => !hits.some(other => other !== el && el.contains(other)))
      }
      const roleTrigger = () => [...doc.querySelectorAll<HTMLElement>('button, [role="button"], [role="combobox"], [aria-haspopup]')].find(el => !isMenuOption(el) && triggerRe.test(label(el)))
      // La zone de saisie est en fin de page : en repli on prend la dernière correspondance.
      const textTrigger = () => byText(triggerRe).filter(el => !isMenuOption(el)).at(-1)
      const trigger = await waitFor(() => roleTrigger() ?? textTrigger(), opts.menuWaitMs ?? 3000)
      if (!trigger) return false
      // Pastille vidéo : elle affiche déjà l'orientation choisie.
      if (kind === 'video' && optionRe.test(label(trigger))) return true
      trigger.click()
      await human()
      const roleOption = () => [...doc.querySelectorAll<HTMLElement>(RATIO_UI.menuOptions)].find(el => optionRe.test(textOf(el)))
      // Le menu s'ouvre en surcouche, en fin de document : dernière correspondance, hors pastille.
      const textOption = () => byText(optionRe, trigger).at(-1)
      const option = await waitFor(() => roleOption() ?? textOption(), opts.menuWaitMs ?? 2000)
      if (!option) return false
      option.click()
      await human()
      return true
    },

    /** Instantané lisible des boutons et options visibles, joint au message d'erreur quand le format reste introuvable. */
    describeRatioUi(): string {
      const label = (el: Element) => `${el.getAttribute('aria-label') ?? ''} ${textOf(el)}`.replace(/\s+/g, ' ').trim().slice(0, 40)
      const visible = (el: HTMLElement) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length)
      const buttons = [...doc.querySelectorAll<HTMLElement>('button, [role="button"]')].filter(visible).map(label).filter(Boolean).slice(-14)
      const options = [...doc.querySelectorAll<HTMLElement>(RATIO_UI.menuOptions)].filter(visible).map(label).filter(Boolean).slice(0, 10)
      return `boutons : ${JSON.stringify(buttons)} ; options de menu : ${JSON.stringify(options)} ; adresse : ${doc.location?.pathname ?? '?'}`
    },

    async attachFiles(files: File[]): Promise<void> {
      if (files.length === 0) return
      // Relevé : les <input type=file> existent déjà dans la page (pas besoin d'ouvrir le menu d'import).
      const accepts = (input: HTMLInputElement, file: File) => {
        const types = input.accept.toLowerCase().split(',').map(token => token.trim()).filter(Boolean)
        return !types.length || types.some(type => type.startsWith('.') ? file.name.toLowerCase().endsWith(type)
          : type.endsWith('/*') ? file.type.startsWith(type.slice(0, -1)) : type === file.type)
      }
      const matchingInput = (group: File[]): HTMLInputElement | null => {
        const candidates = (findAll(SELECTORS.fileInput) as HTMLInputElement[])
          .filter(input => !input.disabled && (group.length === 1 || input.multiple) && group.every(file => accepts(input, file)))
        return candidates.find(input => input.multiple && !input.accept) ?? candidates[0] ?? null
      }
      let pending = [...files]
      while (pending.length) {
        const choose = () => matchingInput(pending) ?? matchingInput([pending[0]])
        let input = choose()
        if (!input) {
          find(SELECTORS.plusMenu)?.click()
          await human()
          findAll(SELECTORS.menuItems).find(e => TEXTS.uploadItem.test(textOf(e)))?.click()
          input = await waitFor(choose, 3000)
        }
        if (!input) throw new AdapterError('interface', `Gemini ne propose aucun champ pour joindre « ${pending[0].name} ».`, 'attachFiles')
        const mismatch = input.multiple ? pending.findIndex(file => !accepts(input, file)) : 1
        const group = pending.slice(0, mismatch < 0 ? pending.length : mismatch)
        const dt = new DataTransfer()
        group.forEach(file => dt.items.add(file))
        input.files = dt.files
        input.dispatchEvent(new Event('change', { bubbles: true }))
        pending = pending.slice(group.length)
        await human()
      }
    },

    async typePrompt(text: string): Promise<void> {
      const ed = find(SELECTORS.input)
      if (!ed) throw new AdapterError('interface', 'Interface Gemini non reconnue : champ de saisie introuvable.', 'typePrompt')
      ed.focus()
      if (ed instanceof HTMLTextAreaElement || ed instanceof HTMLInputElement) {
        ed.value = text
      } else if (insertViaExecCommand(doc, ed, text)) {
        await human()
        return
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

    async send(timeoutMs = 5000): Promise<void> {
      const btn = await waitFor(() => {
        const b = find<HTMLButtonElement>(SELECTORS.send)
        return b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' ? b : null
      }, timeoutMs)
      if (!btn) throw new AdapterError('interface', 'Interface Gemini non reconnue : bouton d’envoi introuvable ou inactif.', 'send')
      btn.click()
      await human()
    },

    async awaitOutcome(kind: MediaKind, timeoutMs: number): Promise<Outcome> {
      const probe = (): Outcome | null => {
        const sels = kind === 'image' ? SELECTORS.image : SELECTORS.video
        for (const s of sels) {
          const el = doc.querySelector<HTMLElement>(s)
          const url = el && ((el as HTMLImageElement | HTMLVideoElement).currentSrc || el.getAttribute('src') || el.querySelector('source')?.getAttribute('src'))
          if (url) return { ok: true, media: { url } }
        }
        const text = responseText()
        const quota = TEXTS.quota.find(r => r.test(text))
        if (quota) return { ok: false, code: 'quota', message: 'Quota Gemini atteint.' }
        if (TEXTS.refusal.some(r => r.test(text)))
          return { ok: false, code: 'refus', message: `Gemini a refusé : ${text.replace(TRAILING_ICONS, '').trim().slice(0, 200)}` }
        return null
      }
      const r = await waitFor(probe, timeoutMs)
      return r ?? { ok: false, code: 'interface', message: 'Aucun résultat reconnu avant la fin du délai (interface Gemini non reconnue ?).' }
    },

    conversationUrl(): string | null {
      return /\/app\/[A-Za-z0-9]+/.test(doc.location?.pathname ?? '') ? doc.location.href : null
    },
  }
}

export type GeminiAdapter = ReturnType<typeof createGeminiAdapter>
