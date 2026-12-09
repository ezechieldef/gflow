import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { describe, expect, it } from 'vitest'
import MediaCard from '../src/app/components/MediaCard.vue'
import type { Asset } from '../src/storage/types'

const video: Asset = {
  id: 'clip', projectId: 'p', type: 'video', path: 'clip.mp4', mime: 'video/mp4',
  width: 1080, height: 1920, duration: 8, origin: 'import', createdAt: 0,
}

function card(props: InstanceType<typeof MediaCard>['$props']) {
  return mount(MediaCard, { props, global: { plugins: [createPinia()] } })
}

describe('MediaCard', () => {
  it('galerie : seul le ▶ des vidéos reste affiché, la durée est dans le DOM', () => {
    const w = card({ asset: video })
    expect(w.get('[data-test=media-type]').attributes('aria-label')).toBe('Vidéo')
    expect(w.get('[data-test=media-duration]').text()).toBe('0:08')
    expect(w.find('[data-test=media-ratio]').exists()).toBe(false)
  })

  it('galerie : aucun marqueur de type sur une image ; le viewer garde type et ratio', async () => {
    const image = { ...video, type: 'image' as const, duration: null }
    const w = card({ asset: image })
    expect(w.find('[data-test=media-type]').exists()).toBe(false)
    expect(w.find('[data-test=media-ratio]').exists()).toBe(false)
    expect(w.find('[data-test=media-duration]').exists()).toBe(false)
    await w.setProps({ mode: 'viewer' })
    expect(w.get('[data-test=media-type]').attributes('aria-label')).toBe('Image')
    expect(w.get('[data-test=media-ratio]').text()).toBe('9:16')
  })

  it('masque la durée inconnue', () => {
    const w = card({ asset: { ...video, duration: null } })
    expect(w.find('[data-test=media-duration]').exists()).toBe(false)
  })

  it('présente la demande en attente sans inventer une durée', () => {
    const w = card({ type: 'video', ratio: '16:9', status: 'en_attente' })
    expect(w.get('[data-test=media-type]').attributes('aria-label')).toBe('Vidéo')
    expect(w.text()).toContain('en attente')
    expect(w.find('[data-test=media-duration]').exists()).toBe(false)
  })
})
