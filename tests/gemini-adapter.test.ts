import { describe, it, expect, beforeEach } from 'vitest'
import { createGeminiAdapter, AdapterError } from '../src/gemini/gemini-adapter'

const fast = { pollMs: 5, humanDelay: async () => {} }
const page = (html: string) => { document.body.innerHTML = html }
const INPUT = '<rich-textarea><div class="ql-editor" contenteditable="true" role="textbox"></div></rich-textarea><button class="send-button" aria-label="Envoyer le message"></button><input type="file" />'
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
    const input = document.querySelector('input[type=file]') as HTMLInputElement
    expect(input.files?.length).toBe(1)
    expect(input.files?.[0].name).toBe('a.png')
  })
  it('typePrompt met le texte et déclenche input', async () => {
    let fired = 0
    const ed = document.querySelector('.ql-editor')!
    ed.addEventListener('input', () => fired++)
    await adapter.typePrompt('Bonjour\nmonde')
    expect(ed.textContent).toContain('Bonjour')
    expect(ed.textContent).toContain('monde')
    expect(fired).toBeGreaterThan(0)
  })
  it('send clique sur le bouton d’envoi', async () => {
    let clicked = false
    document.querySelector('.send-button')!.addEventListener('click', () => (clicked = true))
    await adapter.send()
    expect(clicked).toBe(true)
  })
  it('selectMode clique sur l’outil vidéo quand il existe, sinon renvoie false', async () => {
    expect(await adapter.selectMode('video')).toBe(false)
    page(INPUT + '<button>Créer des vidéos</button>')
    let clicked = false
    document.querySelector('button:not(.send-button)')!.addEventListener('click', () => (clicked = true))
    expect(await createGeminiAdapter(document, fast).selectMode('video')).toBe(true)
    expect(clicked).toBe(true)
  })
  it('awaitOutcome → refus', async () => {
    page(INPUT + '<model-response>Je ne peux pas générer cette image car elle enfreint nos règles.</model-response>')
    expect(await adapter.awaitOutcome('image', 200)).toMatchObject({ ok: false, code: 'refus' })
  })
  it('awaitOutcome → quota', async () => {
    page(INPUT + '<model-response>Vous avez atteint votre limite de générations pour aujourd’hui.</model-response>')
    expect(await adapter.awaitOutcome('image', 200)).toMatchObject({ ok: false, code: 'quota' })
  })
  it('awaitOutcome → interface si rien n’apparaît avant le délai', async () => {
    expect(await adapter.awaitOutcome('image', 40)).toMatchObject({ ok: false, code: 'interface' })
  })
  it('awaitOutcome → ok quand une image générée apparaît', async () => {
    setTimeout(() => page(INPUT + '<model-response><generated-image><img src="https://lh3.example/x.png"></generated-image></model-response>'), 20)
    const r = await adapter.awaitOutcome('image', 500)
    expect(r).toEqual({ ok: true, media: { url: 'https://lh3.example/x.png' } })
  })
  it('awaitOutcome → ok quand une vidéo apparaît', async () => {
    page(INPUT + '<model-response><video src="https://v.example/x.mp4"></video></model-response>')
    expect(await adapter.awaitOutcome('video', 200)).toEqual({ ok: true, media: { url: 'https://v.example/x.mp4' } })
  })
  it('AdapterError porte code et étape', () => {
    const e = new AdapterError('interface', 'x', 'send')
    expect(e).toMatchObject({ code: 'interface', step: 'send' })
  })
})
