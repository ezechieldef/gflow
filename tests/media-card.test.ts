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
  it('affiche le type, le ratio et la durée d’une vidéo', () => {
    const w = card({ asset: video })
    expect(w.get('[data-test=media-type]').attributes('aria-label')).toBe('Vidéo')
    expect(w.get('[data-test=media-ratio]').text()).toBe('9:16')
    expect(w.get('[data-test=media-duration]').text()).toBe('0:08')
  })

  it('masque la durée inconnue ou celle d’une image', async () => {
    const w = card({ asset: { ...video, duration: null } })
    expect(w.find('[data-test=media-duration]').exists()).toBe(false)
    await w.setProps({ asset: { ...video, type: 'image' } })
    expect(w.get('[data-test=media-type]').attributes('aria-label')).toBe('Image')
    expect(w.find('[data-test=media-duration]').exists()).toBe(false)
  })

  it('présente la demande en attente sans inventer une durée', () => {
    const w = card({ type: 'video', ratio: '16:9', status: 'en_attente' })
    expect(w.get('[data-test=media-type]').attributes('aria-label')).toBe('Vidéo')
    expect(w.get('[data-test=media-ratio]').text()).toBe('16:9')
    expect(w.text()).toContain('en attente')
    expect(w.find('[data-test=media-duration]').exists()).toBe(false)
  })
})
