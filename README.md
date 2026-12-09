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

## Développement

```bash
npm test          # tests unitaires (Vitest)
npm run build     # vérification des types + build de l'extension
```

## Gemini : sélecteurs à maintenir

Toute connaissance du DOM de Gemini est dans `src/gemini/gemini-adapter.ts` (`SELECTORS`, `TEXTS`). Si une génération échoue avec « interface Gemini non reconnue », mettre ces valeurs à jour — procédure et liste de vérifications dans `docs/gemini-selectors.md`.

Délais maximaux (3 min image, 15 min vidéo) : `timeouts` dans `src/app/services/generation-service.ts`.
