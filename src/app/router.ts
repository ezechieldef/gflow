import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'
import HomeView from './views/HomeView.vue'
import ProjectView from './views/ProjectView.vue'
import CharacterView from './views/CharacterView.vue'
import SceneView from './views/SceneView.vue'
import GenerationView from './views/GenerationView.vue'

export const routes: RouteRecordRaw[] = [
  { path: '/', component: HomeView },
  { path: '/p/:pid/:section(all|characters|scenes|generations|imports|trash)?', component: ProjectView },
  { path: '/p/:pid/character/:cid', component: CharacterView },
  { path: '/p/:pid/scene/:sid', component: SceneView },
  { path: '/p/:pid/generation/:gid', component: GenerationView },
]

export const router = createRouter({ history: createWebHashHistory(), routes })
