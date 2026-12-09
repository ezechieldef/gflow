<script setup lang="ts">
import { nextTick, useId, useTemplateRef } from 'vue'
import UiIcon from './UiIcon.vue'

// Menu ⋯ en popover : le slot contient des <button role="menuitem">. Flèches haut/bas, Échap et clic extérieur gérés.
withDefaults(defineProps<{ label?: string; icon?: 'more' | 'moreVertical' | 'filter'; align?: 'start' | 'end' }>(), { label: 'Plus d’actions', icon: 'more', align: 'end' })
const id = useId()
const anchor = `--m${id.replace(/[^a-zA-Z0-9]/g, '')}`
const pop = useTemplateRef<HTMLElement>('pop')

function items() { return Array.from(pop.value?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled), button:not(:disabled)') ?? []) }
async function onToggle(e: Event) {
  if ((e as ToggleEvent).newState === 'open') { await nextTick(); items()[0]?.focus() }
}
function onKey(e: KeyboardEvent) {
  const list = items(); const i = list.indexOf(document.activeElement as HTMLElement)
  if (e.key === 'ArrowDown') { e.preventDefault(); list[(i + 1) % list.length]?.focus() }
  else if (e.key === 'ArrowUp') { e.preventDefault(); list[(i - 1 + list.length) % list.length]?.focus() }
}
function onClick(e: MouseEvent) {
  if ((e.target as HTMLElement).closest('[role="menuitem"]')) pop.value?.hidePopover?.()
}
</script>

<template>
  <span class="menu-wrap" :style="{ '--anchor': anchor }">
    <button type="button" class="menu-trigger" :popovertarget="id" :aria-label="label" aria-haspopup="menu"><UiIcon :name="icon" /></button>
    <div :id="id" ref="pop" popover="auto" role="menu" class="menu glass" :class="`menu--${align}`" @toggle="onToggle" @keydown="onKey" @click="onClick">
      <slot />
    </div>
  </span>
</template>

<style scoped>
.menu-wrap { position: relative; display: inline-flex; }
.menu-trigger { anchor-name: var(--anchor); display: grid; place-items: center; width: 40px; min-height: 40px; padding: 0; border-radius: 50%; background: transparent; color: inherit; }
.menu-trigger:hover:not(:disabled) { background: var(--color-raised); }
.menu { position: fixed; position-anchor: var(--anchor); inset: auto; top: anchor(bottom); margin: .4rem 0 0; position-try-fallbacks: flip-block, flip-inline; padding: .35rem; min-width: 12rem; border: 0; border-radius: var(--radius-panel); color: var(--color-ink); box-shadow: 0 16px 48px #000a; }
.menu--end { right: anchor(right); }
.menu--start { left: anchor(left); }
.menu:popover-open { display: grid; gap: 1px; animation: menu-in 160ms ease; }
.menu :slotted(button), .menu :slotted(label) { display: flex; align-items: center; gap: .6rem; width: 100%; min-height: 36px; padding: .4rem .7rem; background: transparent; border-radius: 10px; text-align: start; font-size: .9375rem; }
.menu :slotted(button:hover), .menu :slotted(button:focus-visible) { background: var(--color-overlay); }
@keyframes menu-in { from { opacity: 0; transform: translateY(-4px); } }
</style>
