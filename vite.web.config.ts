import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'

// Build statique de l'app seule (sans extension), à héberger : chemins relatifs, utilisable sous n'importe quel sous-dossier.
export default defineConfig({
  base: './',
  plugins: [tailwindcss(), vue()],
  build: { target: 'es2022', outDir: 'dist-web', rollupOptions: { input: { app: 'app.html' } } },
})
