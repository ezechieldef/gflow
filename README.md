# Atelier

Outil local (extension Chrome MV3 + app Vue 3) pour organiser projets, personnages, storyboards, montages et générations, en déléguant chaque génération image/vidéo à **gemini.google.com** dans votre Chrome connecté.

Les storyboards se partagent en JSON et les montages s’exportent localement en MP4 (H.264 et AAC) dans le dossier `exports/` du projet. À la première ouverture d’une base antérieure, Atelier supprime les anciennes fiches Scène et conserve leurs médias.

Spec : `docs/specs/2026-12-09-atelier-design.md` · Plan : `docs/superpowers/plans/2026-12-09-atelier.md`

## Installation

```bash
npm install
npm run build
```

Puis dans Chrome : `chrome://extensions` → activer le *mode développeur* → *Charger l'extension non empaquetée* → choisir le dossier `dist/`.
Cliquer sur l'icône Atelier ouvre l'app ; au premier lancement, choisir le dossier de stockage (ex. `~/Atelier`).

## Version web (onglet normal, agents IA)

L'app seule (sans l'extension) se compile avec `npm run build:web` (sortie `dist-web/`, chemins relatifs) et se publie sur n'importe quel hébergement statique ; `.github/workflows/pages.yml` la publie sur GitHub Pages à chaque push sur `main`.

1. Publier, puis noter l'adresse, par ex. `https://<compte>.github.io/<dépôt>/app.html`.
2. Dans `.env` : `VITE_WEB_APP_URL=<cette adresse>`, puis `npm run build` et recharger l'extension.
3. La barre latérale affiche alors « Ouvrir dans un onglet » (jamais dans la version web elle-même). Le lien ajoute `?ext=<id>` : la page parle au service worker par un port externe, dont le manifest autorise l'origine hébergée.

Les données ne quittent pas votre machine : la page hébergée n'est que du code, et lit/écrit le dossier que vous choisissez. Le dossier se choisit une fois dans cet onglet (droits propres à chaque origine). L'extension doit rester installée et activée.

## Développement

```bash
npm test          # tests unitaires (Vitest)
npm run build     # vérification des types + build de l'extension
```

## Gemini : sélecteurs à maintenir

Toute connaissance du DOM de Gemini est dans `src/gemini/gemini-adapter.ts` (`SELECTORS`, `TEXTS`). Si une génération échoue avec « interface Gemini non reconnue », mettre ces valeurs à jour — procédure et liste de vérifications dans `docs/gemini-selectors.md`.

Délais maximaux (3 min image, 15 min vidéo) : `timeouts` dans `src/app/services/generation-service.ts`.
