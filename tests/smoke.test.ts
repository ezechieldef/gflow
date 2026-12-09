import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import App from '../src/app/App.vue'

describe('App', () => {
  it('affiche le nom Atelier', () => {
    expect(mount(App).text()).toContain('Atelier')
  })
})
