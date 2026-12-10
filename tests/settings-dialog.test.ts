import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { setupApp } from './ui-helpers'
import SettingsDialog from '../src/app/components/SettingsDialog.vue'

describe('SettingsDialog', () => {
  it('la discussion temporaire est cochée par défaut et le réglage se conserve dans la base', async () => {
    const { plugins, repos } = await setupApp()
    const w = mount(SettingsDialog, { global: { plugins: [...plugins] } })
    const box = w.get('[data-test=temporary-chat]')
    expect((box.element as HTMLInputElement).checked).toBe(true)
    await box.setValue(false)
    expect(repos.temporaryChat).toBe(false)
    await box.setValue(true)
    expect(repos.temporaryChat).toBe(true)
  })
})

describe('compte Google pour Gemini', () => {
  it('0 par défaut, modifiable, et transmis aux tâches puis à l’adresse ouverte', async () => {
    const { plugins, repos } = await setupApp()
    const w = mount(SettingsDialog, { global: { plugins: [...plugins] } })
    expect((w.get('[data-test=gemini-account]').element as HTMLSelectElement).value).toBe('0')
    await w.get('[data-test=gemini-account]').setValue('2')
    expect(repos.geminiAccount).toBe(2)
    expect(w.text()).toContain('gemini.google.com/u/2/app')
  })
  it('une valeur invalide en base retombe sur le premier compte', async () => {
    const { repos } = await setupApp()
    repos.setSetting('gemini.account', '-3')
    expect(repos.geminiAccount).toBe(0)
    repos.setSetting('gemini.account', 'abc')
    expect(repos.geminiAccount).toBe(0)
  })
})
