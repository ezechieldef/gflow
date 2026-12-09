import { describe, it, expect } from 'vitest'
import { createPinia } from 'pinia'
import { mount } from '@vue/test-utils'
import IngredientPicker from '../src/app/components/IngredientPicker.vue'
import type { Asset, Character, Scene } from '../src/storage/types'

const characters = [{ id: 'c1', name: 'Sandrine' }, { id: 'c2', name: 'Paul' }] as Character[]
const scenes = [{ id: 's1', name: 'Cour de la maison' }] as Scene[]
const assets = [
  { id: 'a1', type: 'image', origin: 'import', path: 'projects/p/imports/photo.png' },
  { id: 'a2', type: 'video', origin: 'generation', path: 'projects/p/generations/clip.mp4' },
  { id: 'a3', type: 'image', origin: 'generation', path: 'projects/p/generations/rendu.png' },
] as Asset[]
const mk = (modelValue = [] as any[]) => mount(IngredientPicker, { props: { characters, scenes, assets, modelValue }, global: { plugins: [createPinia()] } })
const labels = (w: ReturnType<typeof mk>) => w.findAll('[data-test=item]').map(i => i.text())

describe('IngredientPicker', () => {
  it('filtre par onglet', async () => {
    const w = mk()
    await w.get('[data-test=tab-characters]').trigger('click')
    expect(labels(w)).toEqual(['Sandrine', 'Paul'])
    await w.get('[data-test=tab-videos]').trigger('click')
    expect(labels(w)).toEqual(['clip.mp4'])
    await w.get('[data-test=tab-imports]').trigger('click')
    expect(labels(w)).toEqual(['photo.png'])
    await w.get('[data-test=tab-images]').trigger('click')
    expect(labels(w).sort()).toEqual(['photo.png', 'rendu.png'])
  })
  it('filtre par recherche (insensible à la casse)', async () => {
    const w = mk()
    await w.get('[data-test=search]').setValue('SAND')
    expect(labels(w)).toEqual(['Sandrine'])
  })
  it('renvoie les éléments cochés dans l’ordre de sélection', async () => {
    const w = mk()
    await w.get('[data-test=tab-scenes]').trigger('click')
    await w.get('[data-test=item]').trigger('click')
    await w.setProps({ modelValue: w.emitted('update:modelValue')!.at(-1)![0] })
    await w.get('[data-test=tab-characters]').trigger('click')
    await w.findAll('[data-test=item]')[1].trigger('click')
    expect(w.emitted('update:modelValue')!.at(-1)![0]).toEqual([
      { type: 'scene', refId: 's1' }, { type: 'character', refId: 'c2' },
    ])
  })
  it('re-cliquer retire l’élément', async () => {
    const w = mk([{ type: 'character', refId: 'c1' }])
    await w.get('[data-test=tab-characters]').trigger('click')
    await w.findAll('[data-test=item]')[0].trigger('click')
    expect(w.emitted('update:modelValue')!.at(-1)![0]).toEqual([])
  })
})
