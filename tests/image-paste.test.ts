import { describe, it, expect } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setupApp, PNG } from './ui-helpers'
import { imageFromClipboard } from '../src/app/clipboard'
import NewCharacterDialog from '../src/app/components/NewCharacterDialog.vue'
import CharacterView from '../src/app/views/CharacterView.vue'

const png = (name = 'image.png') => new File([PNG], name, { type: 'image/png' })
function pasteEvent(files: File[]) {
  const event = new Event('paste', { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'clipboardData', { value: { files, items: [] } })
  return event
}
async function chooseFile(w: ReturnType<typeof mount>, selector: string, file: File) {
  const input = w.get(selector)
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
  await input.trigger('change')
  await flushPromises()
}

describe('imageFromClipboard', () => {
  it('renvoie la première image, ignore le reste', () => {
    const image = png()
    expect(imageFromClipboard(pasteEvent([new File(['x'], 'a.txt', { type: 'text/plain' }), image]) as ClipboardEvent)).toBe(image)
    expect(imageFromClipboard(pasteEvent([new File(['x'], 'a.txt', { type: 'text/plain' })]) as ClipboardEvent)).toBeNull()
  })
})

describe('Nouveau personnage : coller une image', () => {
  it('une image collée bascule sur Importer et crée le personnage avec ce portrait', async () => {
    const { plugins, repos } = await setupApp()
    const p = repos.createProject('P')
    const w = mount(NewCharacterDialog, { props: { projectId: p.id }, global: { plugins: [...plugins] } })
    await w.get('[data-test=char-name]').setValue('Paul')
    const event = pasteEvent([png()])
    w.get('[data-test=char-name]').element.dispatchEvent(event)
    await flushPromises()
    expect(event.defaultPrevented).toBe(true)
    expect(w.get('[data-test=mode-import]').attributes('aria-pressed')).toBe('true')
    await w.get('[data-test=char-create]').trigger('click')
    await flushPromises()
    const [c] = repos.listCharacters(p.id)
    expect(c.name).toBe('Paul')
    expect(repos.getAsset(c.portraitAssetId!)).toMatchObject({ type: 'image', origin: 'import' })
  })
  it('un collage sans image est ignoré', async () => {
    const { plugins, repos } = await setupApp()
    const p = repos.createProject('P')
    const w = mount(NewCharacterDialog, { props: { projectId: p.id }, global: { plugins: [...plugins] } })
    w.get('[data-test=char-name]').element.dispatchEvent(pasteEvent([]))
    await flushPromises()
    expect(w.get('[data-test=mode-prompt]').attributes('aria-pressed')).toBe('true')
  })
})

describe('Page personnage : modifier les images', () => {
  async function mk() {
    const app = await setupApp()
    const p = app.repos.createProject('P')
    const c = app.repos.createCharacter(p.id, 'Sandrine')
    await app.router.push(`/p/${p.id}/character/${c.id}`)
    const w = mount(CharacterView, { global: { plugins: [...app.plugins] }, attachTo: document.body })
    await flushPromises()
    return { ...app, p, c, w }
  }
  it('choisir un fichier ajoute le portrait puis une version de plus, l’ancienne reste', async () => {
    const { w, repos, c } = await mk()
    await chooseFile(w, '[data-test=replace-input]', png('a.png'))
    const first = repos.getCharacter(c.id)!.portraitAssetId
    expect(first).toBeTruthy()
    await chooseFile(w, '[data-test=replace-input]', png('b.png'))
    const second = repos.getCharacter(c.id)!.portraitAssetId
    expect(second).not.toBe(first)
    expect(repos.listCharacterImages(c.id, 'portrait').map(i => i.assetId)).toEqual([first, second])
    w.unmount()
  })
  it('le corps se modifie séparément du portrait', async () => {
    const { w, repos, c } = await mk()
    await chooseFile(w, '[data-test=replace-input]', png())
    const portrait = repos.getCharacter(c.id)!.portraitAssetId
    await w.get('[data-test=kind-body]').trigger('click')
    await chooseFile(w, '[data-test=replace-input]', png())
    const after = repos.getCharacter(c.id)!
    expect(after.portraitAssetId).toBe(portrait)
    expect(after.bodyAssetId).toBeTruthy()
    expect(after.bodyAssetId).not.toBe(portrait)
    w.unmount()
  })
  it('coller une image remplace l’image du type affiché', async () => {
    const { w, repos, c } = await mk()
    await w.get('[data-test=kind-body]').trigger('click')
    window.dispatchEvent(pasteEvent([png()]))
    await flushPromises()
    expect(repos.getCharacter(c.id)!.bodyAssetId).toBeTruthy()
    expect(repos.getCharacter(c.id)!.portraitAssetId).toBeNull()
    w.unmount()
  })
  it('un fichier qui n’est pas une image affiche une erreur sans rien changer', async () => {
    const { w, repos, c } = await mk()
    await chooseFile(w, '[data-test=replace-input]', new File(['x'], 'a.txt', { type: 'text/plain' }))
    expect(w.get('[data-test=error]').text()).toMatch(/image/i)
    expect(repos.getCharacter(c.id)!.portraitAssetId).toBeNull()
    w.unmount()
  })
})
