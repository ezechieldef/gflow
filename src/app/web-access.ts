/** Port local sur lequel `npm run serve` publie l'app, pour l'ouvrir dans un onglet normal (accessible aux agents IA). */
export const WEB_PORT = 5174

/** Vrai dans la page de l'extension (chrome-extension://…), faux dans un onglet normal servi par localhost. */
export const isExtensionPage = () => location.protocol === 'chrome-extension:'

/** Adresse de l'app servie en local ; `ext` indique au pont à quelle extension se connecter. */
export const webAppUrl = () => `http://localhost:${WEB_PORT}/app.html?ext=${chrome.runtime.id}`
