import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import Sidebar from '../src/app/components/Sidebar.vue'

const mocks = vi.hoisted(() => ({ ext: true }))
vi.mock('../src/app/web-access', () => ({
  webAppAvailable: () => mocks.ext,
  webAppUrl: () => 'https://exemple.github.io/atelier/app.html?ext=abc',
}))

function mk() {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { render: () => null } }] })
  return mount(Sidebar, { props: { projectId: 'p', name: 'P', section: 'all', collapsed: false }, global: { plugins: [router] } })
}

describe('Sidebar — ouvrir dans un onglet', () => {
  beforeEach(() => { mocks.ext = true })
  it('propose le lien vers la version localhost hébergée depuis l’extension', () => {
    const a = mk().get('[data-test=open-in-tab]')
    expect(a.attributes('href')).toBe('https://exemple.github.io/atelier/app.html?ext=abc')
    expect(a.attributes('target')).toBe('_blank')
  })
  it('masque le lien dans un onglet normal ou sans adresse configurée', () => {
    mocks.ext = false
    expect(mk().find('[data-test=open-in-tab]').exists()).toBe(false)
  })
})
