import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'
import HomeView from './views/HomeView.vue'
import ProjectView from './views/ProjectView.vue'

export const routes: RouteRecordRaw[] = [
  { path: '/', component: HomeView },
  { path: '/p/:pid/:section(all|characters|scenes|generations|imports|trash)?', component: ProjectView },
]

export const router = createRouter({ history: createWebHashHistory(), routes })
