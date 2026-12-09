import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'
import HomeView from './views/HomeView.vue'
import ProjectView from './views/ProjectView.vue'
import CharacterView from './views/CharacterView.vue'
import StoryboardView from './views/StoryboardView.vue'
import MontageView from './views/MontageView.vue'
import GenerationView from './views/GenerationView.vue'

export const routes: RouteRecordRaw[] = [
  { path: '/', component: HomeView },
  { path: '/p/:pid/:section(all|videos|characters|storyboards|montages|generations|imports|trash)?', component: ProjectView },
  { path: '/p/:pid/character/:cid', component: CharacterView },
  { path: '/p/:pid/storyboard/:sbid', component: StoryboardView },
  { path: '/p/:pid/montage/:mid', component: MontageView },
  { path: '/p/:pid/generation/:gid', component: GenerationView },
]

export const router = createRouter({ history: createWebHashHistory(), routes })
