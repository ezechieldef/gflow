<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { ref } from 'vue'
import SettingsDialog from './SettingsDialog.vue'
import UiMenu from './ui/UiMenu.vue'
import { webAppAvailable, webAppUrl } from '../web-access'

// Masqué dans un onglet normal : on y est déjà.
const settings = ref(false)
const showWebLink = webAppAvailable()

defineProps<{ projectId: string; name: string; section: string; collapsed: boolean }>()
const emit = defineEmits<{ toggle: []; rename: [] }>()

const items = [
  ['all', 'Tout', 'gallery'], ['videos', 'Vidéos', 'video'], ['characters', 'Personnages', 'person'], ['storyboards', 'Storyboards', 'storyboard'],
  ['montages', 'Montages', 'montage'], ['generations', 'Générations', 'spark'], ['imports', 'Importations', 'upload'],
] as const
</script>

<template>
  <nav class="side" :class="{ collapsed }" aria-label="Navigation du projet">
    <div class="side-head">
      <router-link to="/" class="home-link" aria-label="Projets" title="Projets"><UiIcon name="home" /></router-link>
      <span class="project-name" :title="name">{{ name }}</span>
      <UiMenu v-if="!collapsed" label="Actions du projet" icon="moreVertical">
        <button type="button" role="menuitem" data-test="rename-project" @click="emit('rename')">Renommer</button>
      </UiMenu>
    </div>
    <router-link v-for="[id, label, icon] in items" :key="id" :to="`/p/${projectId}/${id}`" class="nav-item" :class="{ active: section === id }" :aria-current="section === id ? 'page' : undefined" :title="label">
      <UiIcon :name="icon" /><span class="nav-label">{{ label }}</span>
    </router-link>
    <div class="side-foot">
      <a v-if="showWebLink" :href="webAppUrl()" target="_blank" rel="noopener" class="nav-item" data-test="open-in-tab" title="Ouvrir la version web dans un onglet">
        <UiIcon name="external" /><span class="nav-label">Ouvrir dans un onglet</span>
      </a>
      <button type="button" class="nav-item" data-test="open-settings" title="Réglages" @click="settings = true">
        <UiIcon name="settings" /><span class="nav-label">Réglages</span>
      </button>
      <router-link :to="`/p/${projectId}/trash`" class="nav-item" :class="{ active: section === 'trash' }" :aria-current="section === 'trash' ? 'page' : undefined" title="Corbeille">
        <UiIcon name="trash" /><span class="nav-label">Corbeille</span>
      </router-link>
      <button type="button" class="nav-item collapse" :aria-label="collapsed ? 'Déployer la navigation' : 'Réduire la navigation'" :aria-expanded="!collapsed" @click="emit('toggle')">
        <UiIcon name="panel" /><span class="nav-label">Réduire</span>
      </button>
    </div>
    <SettingsDialog v-if="settings" @close="settings = false" />
  </nav>
</template>

<style scoped>
.side { position: sticky; top: 0; height: 100dvh; display: flex; flex-direction: column; gap: .2rem; padding: .5rem .625rem; overflow: auto; background: var(--color-canvas); }
.side-head { display: flex; align-items: center; gap: .3rem; min-height: 48px; margin-bottom: .6rem; }
.home-link { display: grid; place-items: center; flex: none; width: 40px; height: 40px; border-radius: 50%; color: var(--color-ink); }
.home-link:hover { background: var(--color-raised); }
.project-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 1rem; font-weight: 500; }
.nav-item { display: flex; align-items: center; gap: .8rem; width: 100%; min-height: 44px; padding: 0 .85rem; white-space: nowrap; color: var(--color-subtle); background: transparent; border-radius: 9999px; font-size: .9375rem; text-align: start; }
.nav-item svg { flex: none; width: 20px; height: 20px; }
.nav-item:hover:not(:disabled) { background: var(--color-surface); color: var(--color-ink); }
.nav-item.active { background: var(--color-surface); color: var(--color-ink); }
.nav-item.active svg { color: #fff; }
.side-foot { margin-top: auto; display: grid; gap: .2rem; }
.collapsed .side-head { flex-direction: column; margin-bottom: .3rem; }
.collapsed .project-name { display: none; }
.collapsed .nav-item { justify-content: center; padding-inline: 0; }
.collapsed .nav-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (max-width: 480px) { .side { padding-inline: .25rem; } }
</style>
