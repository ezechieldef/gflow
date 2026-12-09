import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './router'
import '@fontsource-variable/inter/wght.css'
import './theme.css'

createApp(App).use(createPinia()).use(router).mount('#app')
