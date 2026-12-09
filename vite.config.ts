import { defineConfig, loadEnv } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { crx } from '@crxjs/vite-plugin'
import manifest from './manifest.config'

export default defineConfig(({ mode }) => ({
  plugins: [tailwindcss(), vue(), crx({ manifest: manifest(loadEnv(mode, process.cwd(), 'VITE_').VITE_WEB_APP_URL) })],
  build: { target: 'es2022', rollupOptions: { input: { app: 'app.html' } } },
}))
