/** Adresse publique de l'app hébergée (build `npm run build:web`), fixée à la compilation : VITE_WEB_APP_URL dans `.env`. */
const base = (import.meta.env.VITE_WEB_APP_URL as string | undefined)?.trim()

/** Vrai dans la page de l'extension (chrome-extension://…), faux dans un onglet normal. */
export const isExtensionPage = () => location.protocol === 'chrome-extension:'

/** Le lien n'existe que dans l'extension, et seulement si une adresse hébergée est configurée. */
export const webAppAvailable = () => isExtensionPage() && !!base

/** `ext` indique à la page hébergée à quelle extension se connecter. */
export const webAppUrl = () => `${base}${base!.includes('?') ? '&' : '?'}ext=${chrome.runtime.id}`
