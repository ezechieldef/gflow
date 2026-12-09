import { defineManifest } from '@crxjs/vite-plugin'

export default defineManifest({
  manifest_version: 3,
  name: 'Atelier',
  version: '0.1.0',
  action: { default_title: 'Atelier' },
  background: { service_worker: 'src/background/service-worker.ts', type: 'module' },
  permissions: ['storage', 'tabs', 'downloads', 'unlimitedStorage', 'alarms'],
  host_permissions: [
    'https://gemini.google.com/*',
    // Hôtes des médias générés (relevé) : lus par le service worker.
    'https://lh3.google.com/*',
    'https://*.googleusercontent.com/*',
    'https://*.usercontent.google.com/*',
  ],
  content_scripts: [
    { matches: ['https://gemini.google.com/*'], js: ['src/gemini/content-script.ts'], run_at: 'document_idle' },
  ],
})
