import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { crx } from '@crxjs/vite-plugin'
import manifest from './manifest.config'

export default defineConfig({
  plugins: [tailwindcss(), vue(), crx({ manifest })],
  build: { target: 'es2022', rollupOptions: { input: { app: 'app.html' } } },
})
