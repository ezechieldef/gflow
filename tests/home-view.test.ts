import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { setupApp, flush } from './ui-helpers'
import HomeView from '../src/app/views/HomeView.vue'
import FolderGate from '../src/app/views/FolderGate.vue'
import { useWorkspace } from '../src/app/stores/workspace'

describe('FolderGate', () => {
  it('sans dossier → bouton « Choisir le dossier de l’Atelier »', async () => {
    const { plugins } = await setupApp()
    useWorkspace().status = 'no-folder'
    expect(mount(FolderGate, { global: { plugins: [...plugins] } }).text()).toContain('Choisir le dossier de l’Atelier')
  })
  it('need-permission → bouton « Autoriser l’accès au dossier »', async () => {
    const { plugins } = await setupApp()
    useWorkspace().status = 'need-permission'
    expect(mount(FolderGate, { global: { plugins: [...plugins] } }).text()).toContain('Autoriser l’accès au dossier')
  })
  it('error → affiche le message', async () => {
    const { plugins } = await setupApp()
    const ws = useWorkspace(); ws.status = 'error'; ws.error = 'disque plein'
    expect(mount(FolderGate, { global: { plugins: [...plugins] } }).text()).toContain('disque plein')
  })
})

describe('HomeView', () => {
  it('liste vide → message d’invitation', async () => {
    const { plugins } = await setupApp()
    expect(mount(HomeView, { global: { plugins: [...plugins] } }).text()).toContain('Créez votre premier projet')
  })
  it('crée un projet', async () => {
    const { plugins, repos } = await setupApp()
    const w = mount(HomeView, { global: { plugins: [...plugins] } })
    await w.get("[data-test=new-project]").trigger("click")
    await w.get('[data-test=new-name]').setValue('BAYLO')
    await w.get('[data-test=create]').trigger('click')
    expect(repos.listProjects().map(p => p.name)).toEqual(['BAYLO'])
    expect(w.text()).toContain('BAYLO')
  })
  it('nom vide → pas de création', async () => {
    const { plugins, repos } = await setupApp()
    const w = mount(HomeView, { global: { plugins: [...plugins] } })
    await w.get("[data-test=new-project]").trigger("click")
    await w.get('[data-test=new-name]').setValue('   ')
    await w.get('[data-test=create]').trigger('click')
    expect(repos.listProjects()).toHaveLength(0)
  })
  it('renomme un projet', async () => {
    const { plugins, repos } = await setupApp()
    const p = repos.createProject('Ancien')
    const w = mount(HomeView, { global: { plugins: [...plugins] } })
    await w.get(`[data-test=rename-${p.id}]`).trigger('click')
    await w.get('[data-test=rename-input]').setValue('Nouveau')
    await w.get('[data-test=rename-input]').trigger('keydown.enter')
    expect(repos.getProject(p.id)!.name).toBe('Nouveau')
  })
  it('supprime après confirmation seulement', async () => {
    const { plugins, repos } = await setupApp()
    const p = repos.createProject('X')
    const w = mount(HomeView, { global: { plugins: [...plugins] } })
    await w.get(`[data-test=delete-${p.id}]`).trigger('click')
    expect(repos.listProjects()).toHaveLength(1)
    await w.get('[data-test=confirm-ok]').trigger('click')
    await flush()
    expect(repos.listProjects()).toHaveLength(0)
  })
})
