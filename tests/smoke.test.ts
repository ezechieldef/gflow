import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import App from '../src/app/App.vue'
import { routes } from '../src/app/router'

describe('App', () => {
  it('affiche le nom Atelier avant l’ouverture du dossier', () => {
    const router = createRouter({ history: createMemoryHistory(), routes })
    expect(mount(App, { global: { plugins: [createPinia(), router] } }).text()).toContain('Atelier')
  })
})
