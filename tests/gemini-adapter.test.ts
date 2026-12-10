import { describe, it, expect, beforeEach } from 'vitest'
import { createGeminiAdapter, AdapterError } from '../src/gemini/gemini-adapter'

const fast = { pollMs: 5, humanDelay: async () => {}, menuWaitMs: 30 }
const page = (html: string) => { document.body.innerHTML = html }
const INPUT = '<div data-test-id="prompt-input" contenteditable="true" role="textbox" aria-label="Demandez à Gemini"></div><button data-test-id="send-button" aria-label="Envoyer un message"></button><input type="file" accept="image/*" multiple><input type="file" multiple>'
let adapter: ReturnType<typeof createGeminiAdapter>
beforeEach(() => { page(INPUT); adapter = createGeminiAdapter(document, fast) })

describe('gemini-adapter', () => {
  it('waitUntilReady réussit quand le champ de saisie existe', async () => {
    await expect(adapter.waitUntilReady(200)).resolves.toBeUndefined()
  })
  it('waitUntilReady échoue en interface si le champ est absent', async () => {
    page('<div></div>')
    await expect(adapter.waitUntilReady(30)).rejects.toMatchObject({ code: 'interface' })
  })
  it('attachFiles ajoute les fichiers à l’input', async () => {
    const f = new File([new Uint8Array([1, 2])], 'a.png', { type: 'image/png' })
    await adapter.attachFiles([f])
    // l'input « tout type, plusieurs fichiers » (sans accept) est choisi, pas celui limité aux images
    const input = document.querySelectorAll('input[type=file]')[1] as HTMLInputElement
    expect(input.files?.length).toBe(1)
    expect(input.files?.[0].name).toBe('a.png')
  })
  it('confie les vidéos au champ compatible avec leur type', async () => {
    page('<input type="file" accept="image/*" multiple><input type="file" accept="video/*,.mov" multiple>')
    const clip = new File([new Uint8Array([5, 9])], 'clip.mp4', { type: 'video/mp4' })
    await adapter.attachFiles([clip])
    const chosen = document.querySelector<HTMLInputElement>('input[accept^="video"]')!
    expect(chosen.files?.[0]).toBe(clip)
  })
  it('sépare les fichiers si Gemini présente un champ pour chaque média', async () => {
    page('<input type="file" accept="image/*" multiple><input type="file" accept="video/*">')
    const image = new File(['a'], 'portrait.png', { type: 'image/png' })
    const video = new File(['b'], 'prise.webm', { type: 'video/webm' })
    await adapter.attachFiles([image, video])
    expect(document.querySelector<HTMLInputElement>('input[accept^="image"]')!.files?.[0]).toBe(image)
    expect(document.querySelector<HTMLInputElement>('input[accept^="video"]')!.files?.[0]).toBe(video)
  })
  it('ignore la vidéo jointe lorsque le résultat est encore absent', async () => {
    page(INPUT + '<video src="blob:aperçu"></video>')
    expect(await adapter.awaitOutcome('video', 20)).toMatchObject({ ok: false })
  })
  it('typePrompt met le texte et déclenche input', async () => {
    let fired = 0
    const ed = document.querySelector('[data-test-id=prompt-input]')!
    ed.addEventListener('input', () => fired++)
    await adapter.typePrompt('Bonjour\nmonde')
    expect(ed.textContent).toContain('Bonjour')
    expect(ed.textContent).toContain('monde')
    expect(fired).toBeGreaterThan(0)
  })
  it('send clique sur le bouton d’envoi', async () => {
    let clicked = false
    document.querySelector('[data-test-id=send-button]')!.addEventListener('click', () => (clicked = true))
    await adapter.send()
    expect(clicked).toBe(true)
  })
  it('selectMode renvoie false quand l’outil est introuvable', async () => {
    expect(await adapter.selectMode('video')).toBe(false)
  })
  it('selectMode coche « Créez des vidéos » (le libellé réel est « Créez », pas « Créer »)', async () => {
    page(INPUT + '<div role="menuitemcheckbox" aria-checked="false"><span>movie</span>Créez des vidéos</div><div role="menuitemcheckbox">image_createCréer des images</div>')
    let clicked = ''
    document.querySelectorAll('[role=menuitemcheckbox]').forEach(e => e.addEventListener('click', () => (clicked = e.textContent!)))
    expect(await createGeminiAdapter(document, fast).selectMode('video')).toBe(true)
    expect(clicked).toContain('vidéos')
  })
  it('selectMode ouvre le menu « + » si les outils ne sont pas visibles', async () => {
    page(INPUT + '<button aria-label="Ouvrir le menu de saisie pour sélectionner des outils et des types d\'importation">plus</button>')
    document.querySelector('button[aria-label*="menu de saisie"]')!.addEventListener('click', () => {
      document.body.insertAdjacentHTML('beforeend', '<div role="menuitemcheckbox">image_createCréer des images</div>')
    })
    expect(await createGeminiAdapter(document, fast).selectMode('image')).toBe(true)
  })
  it('awaitOutcome → refus', async () => {
    page(INPUT + '<div data-test-id="model-response">Je ne peux pas générer cette image car elle enfreint nos règles.</div>')
    expect(await adapter.awaitOutcome('image', 200)).toMatchObject({ ok: false, code: 'refus' })
  })
  it('awaitOutcome → quota', async () => {
    page(INPUT + '<div data-test-id="model-response">Vous avez atteint votre limite de générations pour aujourd’hui.</div>')
    expect(await adapter.awaitOutcome('image', 200)).toMatchObject({ ok: false, code: 'quota' })
  })
  it('awaitOutcome → interface si rien n’apparaît avant le délai', async () => {
    expect(await adapter.awaitOutcome('image', 40)).toMatchObject({ ok: false, code: 'interface' })
  })
  it('awaitOutcome → ok quand une image générée apparaît', async () => {
    setTimeout(() => page(INPUT + '<div data-test-id="model-response"><img src="https://lh3.google.com/gg-dl/abc=s2048-rw"></div>'), 20)
    const r = await adapter.awaitOutcome('image', 500)
    expect(r).toEqual({ ok: true, media: { url: 'https://lh3.google.com/gg-dl/abc=s2048-rw' } })
  })
  it('awaitOutcome → ok quand une vidéo apparaît', async () => {
    page(INPUT + '<div data-test-id="model-response"><video src="https://contribution.usercontent.google.com/download?c=x"></video></div>')
    expect(await adapter.awaitOutcome('video', 200)).toEqual({ ok: true, media: { url: 'https://contribution.usercontent.google.com/download?c=x' } })
  })
  it('refus réel relevé : « Je ne peux pas créer ce type de vidéo »', async () => {
    page(INPUT + '<div data-test-id="model-response">Je ne peux pas créer ce type de vidéo. Puis-je vous aider avec autre chose ?</div>')
    expect(await adapter.awaitOutcome('video', 200)).toMatchObject({ ok: false, code: 'refus' })
  })
  it('refus réel : les noms d\'icônes de la barre d\'outils ne polluent pas le message', async () => {
    page(INPUT + '<div data-test-id="model-response">Je ne peux pas générer la vidéo demandée en raison des intérêts de fournisseurs de contenu tiers. Puis-je vous aider avec autre chose ?thumb_upthumb_downrefreshcontent_copymore_horiz</div>')
    const r = await adapter.awaitOutcome('video', 200)
    expect(r).toEqual({ ok: false, code: 'refus', message: 'Gemini a refusé : Je ne peux pas générer la vidéo demandée en raison des intérêts de fournisseurs de contenu tiers. Puis-je vous aider avec autre chose ?' })
  })
  it('AdapterError porte code et étape', () => {
    const e = new AdapterError('interface', 'x', 'send')
    expect(e).toMatchObject({ code: 'interface', step: 'send' })
  })
})

describe('discussion temporaire', () => {
  it('clique le bouton « Discussion temporaire » et attend le retour du champ de saisie', async () => {
    page(INPUT + '<button aria-label="Discussion temporaire">t</button>')
    let clicks = 0
    document.querySelector('button[aria-label="Discussion temporaire"]')!.addEventListener('click', () => { clicks++ })
    adapter = createGeminiAdapter(document, fast)
    await expect(adapter.enableTemporaryChat()).resolves.toBe(true)
    expect(clicks).toBe(1)
  })
  it('ne reclique pas si la discussion temporaire est déjà active', async () => {
    page(INPUT + '<button aria-label="Temporary chat" aria-pressed="true">t</button>')
    let clicks = 0
    document.querySelector('button[aria-pressed]')!.addEventListener('click', () => { clicks++ })
    adapter = createGeminiAdapter(document, fast)
    await expect(adapter.enableTemporaryChat()).resolves.toBe(true)
    expect(clicks).toBe(0)
  })
  it('renvoie false (sans erreur) quand le bouton est introuvable', async () => {
    await expect(adapter.enableTemporaryChat()).resolves.toBe(false)
  })
})

describe('sélection du format', () => {
  // Reproduit le relevé : pastille « Paysage » (menu « Format ») + pastille « Format ».
  function ratioPage(current = 'Paysage') {
    page(INPUT + `<button id="orient">${current}</button><button id="fmt">Format</button><div id="menu"></div>`)
    const picked: string[] = []
    document.getElementById('orient')!.addEventListener('click', () => {
      document.getElementById('menu')!.innerHTML = '<div role="menuitemradio">Paysage (16:9)</div><div role="menuitemradio">Portrait (9:16)</div>'
      document.querySelectorAll('#menu [role]').forEach(el => el.addEventListener('click', () => picked.push(el.textContent!)))
    })
    document.getElementById('fmt')!.addEventListener('click', () => {
      document.getElementById('menu')!.innerHTML = ['1:1', '9:16', '3:4', '4:3', '16:9'].map(r => `<div role="menuitem">${r}</div>`).join('')
      document.querySelectorAll('#menu [role]').forEach(el => el.addEventListener('click', () => picked.push(el.textContent!)))
    })
    adapter = createGeminiAdapter(document, fast)
    return picked
  }
  it('vidéo 9:16 : ouvre la pastille et choisit « Portrait (9:16) »', async () => {
    const picked = ratioPage()
    await expect(adapter.selectRatio('video', '9:16')).resolves.toBe(true)
    expect(picked).toEqual(['Portrait (9:16)'])
  })
  it('vidéo 16:9 : la pastille indique déjà Paysage, aucun clic', async () => {
    const picked = ratioPage('Paysage')
    await expect(adapter.selectRatio('video', '16:9')).resolves.toBe(true)
    expect(picked).toEqual([])
    expect(document.getElementById('menu')!.innerHTML).toBe('')
  })
  it('vidéo 16:9 alors que la pastille indique Portrait : choisit Paysage', async () => {
    const picked = ratioPage('Portrait')
    await expect(adapter.selectRatio('video', '16:9')).resolves.toBe(true)
    expect(picked).toEqual(['Paysage (16:9)'])
  })
  it('image 3:4 : passe par la pastille « Format » et choisit exactement 3:4', async () => {
    const picked = ratioPage()
    await expect(adapter.selectRatio('image', '3:4')).resolves.toBe(true)
    expect(picked).toEqual(['3:4'])
  })
  it('image 9:16 ne confond pas avec 16:9', async () => {
    const picked = ratioPage()
    await expect(adapter.selectRatio('image', '9:16')).resolves.toBe(true)
    expect(picked).toEqual(['9:16'])
  })
  it('renvoie false quand le sélecteur de format est absent', async () => {
    await expect(adapter.selectRatio('video', '9:16')).resolves.toBe(false)
  })
})

describe('diagnostic du format', () => {
  it('décrit les boutons visibles et les options pour le message d’erreur', () => {
    page(INPUT + '<button>Paysage</button><button aria-label="Format">Format</button>')
    adapter = createGeminiAdapter(document, fast)
    const text = adapter.describeRatioUi()
    expect(text).toContain('boutons')
    expect(text).toContain('options de menu')
  })
})

describe('sélection du format : tolérance aux variantes de DOM', () => {
  it('pastille et options sans rôle ARIA, avec noms d’icônes collés au texte', async () => {
    page(INPUT + '<div id="pill"><span>Paysage</span><mat-icon>expand_less</mat-icon></div><div id="fmt">Format</div><div id="overlay"></div>')
    const picked: string[] = []
    document.getElementById('pill')!.addEventListener('click', () => {
      document.getElementById('overlay')!.innerHTML = '<div class="opt"><span>Paysage (16:9)</span><i>check</i></div><div class="opt"><span>Portrait (9:16)</span></div>'
      document.querySelectorAll('.opt').forEach(el => el.addEventListener('click', () => picked.push((el.querySelector('span') as HTMLElement).textContent!)))
    })
    adapter = createGeminiAdapter(document, fast)
    await expect(adapter.selectRatio('video', '9:16')).resolves.toBe(true)
    expect(picked).toEqual(['Portrait (9:16)'])
  })
  it('un texte long contenant « portrait » dans la page n’est pas pris pour la pastille', async () => {
    page(INPUT + '<p>Un portrait très détaillé d’une femme qui marche lentement dans une rue</p>')
    adapter = createGeminiAdapter(document, fast)
    await expect(adapter.selectRatio('video', '9:16')).resolves.toBe(false)
  })
})
