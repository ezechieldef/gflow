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
