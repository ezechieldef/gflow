# Refonte UI/UX d'Atelier — plan d'implémentation

*Statut : proposition, rien n'est construit. Date : 2026-12-09.*

## 1. Constat (état actuel)

- Front : Vue 3 + Pinia + vue-router (hash), 17 composants/vues, ~1 200 lignes. Tout le style tient dans `src/app/theme.css` (27 lignes, variables CSS + classes `.card`, `.badge`, `.grid`…) et quelques blocs `<style scoped>`.
- Pas de design system : boutons/inputs stylés globalement, mise en page en `style="…"` inline, grilles de vignettes carrées identiques pour tout.
- **Galerie** (`ProjectView`, section Générations) : vignette carrée + statut + 40 caractères du prompt. Rien n'indique image vs vidéo, ni durée, ni ratio.
- Bonne nouvelle : **la durée est déjà mesurée et stockée** (`asset.duration`, via `probeMedia` à l'import et à la fin d'une génération), ainsi que `width/height`. Aucune migration de base nécessaire. Les générations en cours/échec n'ont pas encore d'asset : on affichera le type et le ratio demandés (`generation.settings.ratio`) sans durée.
- Contraintes à respecter : extension MV3 (CSP `script-src 'self'`, pas de CDN → tout est bundlé), 19 fichiers de tests qui s'accrochent à des `data-test="…"` et à des libellés (« Tout », « Personnages »…) → **ces attributs et textes ne bougent pas**.

## 2. Direction visuelle (inspirée de Google Flow)

- Thème sombre, fond quasi noir, surfaces en niveaux de gris subtils, **un seul accent** (violet actuel conservé, affiné), coins arrondis généreux, bordures 1 px à faible contraste, ombres douces uniquement sur les éléments flottants.
- Typographie : Inter (embarquée via `@fontsource-variable/inter`, pas de CDN), échelle serrée (12/13/14/16/20/28).
- **Galerie d'abord** : le projet s'ouvre sur une grille de médias en pleine largeur, façon Flow ; la barre de prompt est **flottante, centrée en bas**, en capsule (ingrédients en pastilles à gauche, réglages image/vidéo + ratio + durée dans la barre, bouton Générer rond).
- Barre latérale rétractable en rail d'icônes (Tout, Personnages, Scènes, Générations, Importations, Corbeille).
- Mouvement sobre : transitions 150 ms, lecture vidéo au survol des vignettes, états de chargement en squelettes (shimmer) pour les générations en cours.

## 3. Galerie : image vs vidéo + durée

Composant `MediaCard` (remplace `AssetThumb` + `.card.tile` dans les grilles) :

- **Badge de type** en haut à gauche : icône image / caméra.
- **Badge durée** en bas à droite pour les vidéos, format `0:08` (`formatDuration(sec)`), affiché si `asset.duration` connu.
- Badge ratio discret (`16:9` / `9:16`) ; la vignette adopte le vrai ratio (grille type « masonry » légère par colonnes) au lieu d'un carré rogné.
- Survol d'une vidéo : lecture muette en boucle ; icône ▶ au repos.
- Génération en attente / en cours : squelette animé + libellé du statut ; échec : bandeau rouge + « Relancer ».
- **Filtres** en tête de la galerie : Tout · Images · Vidéos (+ tri récent/ancien). Compteurs « 12 images · 5 vidéos ».
- Même `MediaCard` réutilisé dans Importations, IngredientPicker et pages Personnage/Scène → cohérence.

## 4. Étapes

Chaque étape laisse `npm test` et `npm run build` verts et se commite seule.

| # | Étape | Fichiers principaux | Vérification |
|---|---|---|---|
| 1 | **Intégrer Tailwind v4** : `tailwindcss` + `@tailwindcss/vite` dans `vite.config.ts`, `@import "tailwindcss"` + `@theme` (couleurs, rayons, police) dans `theme.css`. Les variables actuelles sont gardées en alias le temps de la migration. | `package.json`, `vite.config.ts`, `src/app/theme.css` | `npm run build` OK ; extension rechargée dans Chrome : CSS appliqué (CSP) |
| 2 | **Primitives UI** (petits composants sans logique) : `UiButton` (primary/ghost/danger/icon), `UiBadge`, `UiDialog`, `UiInput`, `UiSegmented` (pour Image/Vidéo, 16:9/9:16), icônes SVG inline (pas de lib). `ConfirmDialog` et les dialogues « Nouveau… » migrent dessus. | `src/app/components/ui/*` | tests dialogues existants verts |
| 3 | **Coque d'application** : `AppShell` (rail latéral rétractable + zone de contenu + en-tête de projet), `Sidebar` refaite, `FolderGate` et `HomeView` (cartes de projets avec aperçu, création en dialogue). | `App.vue`, `Sidebar.vue`, `HomeView.vue`, `FolderGate.vue` | `home-view`, `project-view` verts |
| 4 | **MediaCard + utilitaires** (`formatDuration`, `mediaLabel`) avec tests unitaires ; mise à jour de `AssetThumb`. | `components/MediaCard.vue`, `src/app/format.ts`, `tests/format.test.ts`, `tests/media-card.test.ts` | durée `0:08`, badge vidéo/image, absence de durée si inconnue |
| 5 | **Galerie du projet** : sections Personnages/Scènes/Générations/Importations en grilles `MediaCard`, filtres Images/Vidéos, états squelette/échec, en-têtes de section modernisés. | `ProjectView.vue`, `TrashView.vue` | `project-view`, `trash` verts + nouveau test filtres |
| 6 | **Barre de prompt flottante** façon Flow : capsule centrée, pastilles d'ingrédients avec miniature, sélecteur d'ingrédients en popover (grille `MediaCard` compacte), `UiSegmented` pour type/ratio, « Prompt final » en panneau repliable. `TaskPanel` devient une pile de toasts/puces de progression au-dessus de la barre. | `PromptBar.vue`, `IngredientPicker.vue`, `TaskPanel.vue` | `prompt-bar`, `ingredient-picker` verts |
| 7 | **Pages détail** : `GenerationView` en visionneuse (média grand format à gauche, panneau prompt/ingrédients/actions à droite, métadonnées : type, durée, ratio, résolution) ; `CharacterView` et `SceneView` en mise en page deux colonnes. | `GenerationView.vue`, `CharacterView.vue`, `SceneView.vue` | `generation-view`, `character-view`, `scene-view` verts |
| 8 | **Finitions** : états vides illustrés, focus clavier visibles, `prefers-reduced-motion`, contrastes AA, retrait des variables/classes héritées (`.card`, `.badge`, `.grid`) et des `style=""` inline. | transversal | `npm test`, `npm run build`, passage manuel dans Chrome |

## 5. Hors périmètre

- Thème clair, i18n, nouvelles fonctionnalités (épisodes, montage, timeline).
- Aucun changement du service worker, du content script Gemini, du stockage ou du schéma SQLite.

## 6. Risques

- **CSP / CRXJS** : Tailwind v4 génère du CSS statique, pas d'inline script — risque faible, validé dès l'étape 1 en rechargeant l'extension.
- **Tests liés au DOM** : on conserve `data-test` et libellés ; toute modification de texte visible est faite en dernier recours et dans le même commit que le test.
- **Performance de la galerie** : une vignette = une URL blob lue depuis le disque (`useAssetUrl`). Pour les grandes galeries : chargement paresseux via `IntersectionObserver`, lecture vidéo au survol uniquement (`preload="none"` hors survol).
