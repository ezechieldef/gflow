# Refonte visuelle d'Atelier « façon Google Flow » — design

*Date : 2026-12-09 · Statut : en validation · Option retenue : B (habillage + réorganisation des écrans)*

## 1. Intention

Atelier fonctionne, mais il ne fait pas « app moderne ». La référence est **Google Flow**, que l'auteur utilise au quotidien (captures du 2026-12-09 : galerie de projet, composer ouvert, éditeur de scène). Ce qu'il veut retrouver, c'est l'aspect **épuré** :

- fond **noir pur**, **aucune bordure**, profondeur par paliers de gris ;
- **monochrome** : action principale en blanc avec texte noir, plus d'accent violet ;
- les **médias d'abord** : pas de titres de section, de compteurs ni de légendes dans la galerie, actions visibles au survol seulement ;
- **composer en verre** : fond translucide flouté, champ de texte sans bordure, ingrédients en miniatures au-dessus du texte, réglages résumés dans une pastille, envoi par un bouton rond blanc ;
- pages de détail en **plein écran noir**, avec un en-tête minimal.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Une seule langue visuelle cohérente sur tous les écrans : accueil, dossier, galerie, personnage, génération, storyboard, montage, corbeille et dialogues.
- Chaque écran plus calme : moins de texte permanent, moins de boutons visibles en même temps.
- Toutes les fonctions existantes restent accessibles, au pire à un clic de plus (menu ⋯, pastille de réglages).

**Non-objectifs**
- Pas de nouvelle fonction métier (favoris sur les générations, collections, « réutiliser comme ingrédient » depuis la galerie…). Deux ajouts d'ergonomie font exception : la recherche de la galerie et l'entrée « Vidéos » (§4.2).
- Pas de thème clair, pas d'i18n.
- Ne changent pas : stockage, schéma SQLite, service worker, content script Gemini, construction du prompt.

**Anti-objectifs**
- **Une copie de Flow.** Pas de logo Google, pas de Google Sans, pas de textes de Flow : on en reprend l'esprit, pas l'identité.
- Une fonction devenue introuvable, ou cachée uniquement au survol sans accès clavier.
- Des tests mis au vert en supprimant leurs assertions.
- Une perte de lisibilité : contrastes AA sur fond noir, cible de clic ≥ 32 px.

## 3. Contraintes

- Extension Chrome MV3 (CSP `script-src 'self'`) : rien depuis un CDN, et ni police ni icônes externes. Inter reste embarquée via `@fontsource-variable/inter`, et les icônes restent en SVG inline dans `UiIcon.vue`.
- Vue 3 + Tailwind v4 (`src/app/theme.css`) + `<style scoped>`. Aucune nouvelle dépendance d'UI.
- `backdrop-filter` est disponible dans Chrome, la seule cible.
- 25 fichiers de tests (Vitest + happy-dom) s'appuient sur des `data-test` et des libellés. **Tous les `data-test` sont conservés.** Quand un libellé change de place (dans un menu, par exemple), le test est mis à jour dans le même commit, sans perdre ce qu'il vérifie.
- Accessibilité conservée : `:focus-visible` visible, `aria-*` existants, `prefers-reduced-motion`.

## 4. Approches considérées

| | Approche | Compromis | Décision |
|---|---|---|---|
| A | Habillage seul (tokens, sans bordure, fond verre) | Rapide, sans risque, mais l'encombrement reste (titres, compteurs, filtres, boutons permanents) | Écartée : pas épuré |
| **B** | **Habillage + réorganisation des écrans façon Flow** | Plus de travail, des tests à ajuster | **Retenue par l'auteur** |
| C | Réécriture sur une bibliothèque (shadcn-vue, Reka UI) | Dépendances lourdes, réécriture complète, résultat proche de B | Écartée |

## 5. Design

### 5.1 Tokens (`theme.css`)

| Token | Valeur | Usage |
|---|---|---|
| `canvas` | `#000000` | fond de l'app |
| `surface` | `#141414` | menu actif, champs, vignettes vides |
| `raised` | `#1f1f1f` | boutons secondaires, survols, popovers |
| `overlay` | `#2a2a2a` | survol sur `raised` |
| `glass` | `rgb(38 38 38 / .72)` + `backdrop-filter: blur(24px) saturate(140%)` | composer, menus flottants, barre d'actions au survol, toasts |
| `ink` | `#f2f2f2` | texte |
| `subtle` | `#9a9a9a` | texte secondaire, icônes au repos |
| `primary` | `#ffffff` sur texte `#000` | bouton principal, bouton d'envoi |
| `critical` / `success` / `warning` | inchangés (`#ffa1a8` / `#8bdcaf` / `#f5c680`) | états seulement |
| rayons | contrôle 12 px · carte 16 px · composer 28 px · capsules `9999px` | |

- **Plus aucune bordure** sur les boutons, champs, cartes et panneaux. Seule exception : un trait `#ffffff14` de 1 px sur les éléments en verre, pour les détacher d'une image claire. La sélection se marque par un contour blanc de 2 px (comme la vignette active dans Flow).
- Typographie Inter : corps 14, menu 15, titre de page 18 (graisse 500), grands titres 28. Moins de graisses fortes.
- Les variables `violet*` disparaissent. Le focus passe en contour blanc.

### 5.2 Primitives (`components/ui/`)

- `UiButton` : variantes `primary` (blanc/noir, capsule), `default` (`raised`, sans bordure), `ghost`, `danger` (texte rouge), `icon` (rond de 40 px). Ajout d'une variante `glass`.
- `UiInput` / `textarea` / `select` : fond `surface`, sans bordure, survol en `raised`, focus en contour blanc.
- `UiSegmented` : piste `surface`, option active en `overlay` avec texte blanc.
- `UiDialog` : carte `raised` 16 px sur un voile noir à 60 % flouté.
- `UiBadge` : capsule en verre, petits caractères, réservée aux états.
- **Nouveaux** : `UiMenu`, un menu ⋯ en popover (`popover="auto"`, comme le sélecteur d'ingrédients actuel) en verre, navigable au clavier, et `UiTopBar`, l'en-tête de page détail (← titre … actions).

### 5.3 Coque (`AppShell`, `Sidebar`)

```
┌──────────────────────────────────────────────────────────────┐
│ ⌂  Nom du projet  ⋮       [🔍 Rechercher…        ] [≡]       │
│ ▣ Tout                                                       │
│ ▶ Vidéos           ┌───┐┌───┐┌───┐┌───┐┌───┐┌───┐            │
│ 🧍 Personnages      │▶  ││   ││▶  ││   ││▶  ││   │            │
│ ▦ Storyboards       └───┘└───┘└───┘└───┘└───┘└───┘            │
│ ⧉ Montages                                                   │
│ ✦ Générations                                                │
│ ⇪ Importations                                               │
│                                                              │
│ ⌫ Corbeille                                                  │
│ ◧ Réduire                                                    │
└──────────────────────────────────────────────────────────────┘
```

- Le menu latéral et le contenu partagent le même fond noir, sans trait de séparation. Les libellés sont plus grands, l'élément actif est une capsule `surface`, et l'icône active passe en blanc.
- En haut du menu : ⌂ (retour aux projets), puis le nom du projet et un ⋮ (Renommer). La marque « Atelier » ne s'affiche que sur l'accueil.
- **Corbeille** et **Réduire** (repliage, qui remplace l'actuel bouton `panel` de l'en-tête) sont regroupés en bas.
- **Barre du haut** (sections galerie seulement) : recherche en capsule au centre, et bouton filtre ≡ qui ouvre un `UiMenu` : *Tout / Images / Vidéos* et *Plus récents / Plus anciens*. Les `data-test="media-filter"` et `media-sort` sont conservés sur ces contrôles.
- Entrée **« Vidéos »** : nouvelle valeur de section `videos` dans la route, équivalente à `all` avec le filtre vidéo pré-appliqué.

### 5.4 Galerie (`ProjectView`, `MediaCard`)

- Plus de titre « Galerie », plus de compteur, plus de titres « Générations » / « Importations » dans `all`. Les médias forment **une seule grille** triée par date ; l'origine (génération ou import) n'est plus séparée visuellement. *(Choix de conception, d'après la capture Flow où les personnages sont mêlés aux médias.)* Dans `all`, les **personnages** entrent dans cette grille (triés par `createdAt`, vignette en portrait 3:4, pastille 🧍 en haut à gauche). Le filtre Images/Vidéos les masque, car ce sont des fiches et non des médias. « + Nouveau personnage » reste dans la section Personnages. Le test du compteur « 2 images · 2 vidéos » est remplacé par un test du filtre.
- **`MediaCard` en mode galerie** *(choix de conception)* : les badges permanents `media-type` (image), `media-ratio` et la légende disparaissent. `media-type` reste uniquement pour le ▶ des vidéos, et `media-duration` reste présent dans le DOM mais visible seulement au survol ou au focus. En modes `viewer` (pages de détail) et `compact` (sélecteur d'ingrédients), les marqueurs actuels sont conservés. Le ratio se lit dans les métadonnées de la page de détail. Les tests sont mis à jour en conséquence.
- **Grille** : lignes de hauteur égale, chaque vignette respectant son vrai ratio, avec 16 px d'écart et des coins de 16 px. Aucune légende.
- **Repos** : petit ▶ rond en verre en haut à gauche sur les vidéos. Durée affichée au survol seulement.
- **Survol et `:focus-within`** : en haut à droite, une barre en verre ⋯ avec les actions existantes : Relancer (génération en échec), Supprimer (import), Télécharger. Libellé du prompt en bas, sur un dégradé, au survol uniquement.
- Génération **en attente ou en cours** : vignette `surface` animée en chatoiement, avec un statut discret. **Échec** : voile rouge sombre, icône, et « Relancer » visible en permanence, car c'est un état qui demande une action.
- **Zone d'import** : plus de cadre pointillé permanent. On peut déposer des fichiers sur toute la galerie (voile « Déposer pour importer » pendant le glisser), et le « + » du composer comme le menu ≡ proposent « Importer des fichiers ». `data-test="import-input"` est conservé.
- **Recherche** : filtre côté client sur le prompt, le nom de personnage ou le nom de fichier, dans la section courante.
- **Personnages** : même grille, nom au survol. « Nouveau personnage » passe en carte « + » en tête de grille.
- **Storyboards / Montages** (`EditingList`) : cartes avec couverture (première prise ou premier clip si disponible, sinon icône), nom et méta au survol. Carte « + Nouveau » en tête ; « Importer JSON » dans un ⋯.
- **Corbeille** : liste de lignes `surface` aérées, avec la vignette si elle est disponible. « Vider la corbeille » reste un bouton `danger` en haut.

### 5.5 Composer (`PromptBar`, `TaskPanel`, `IngredientPicker`)

```
Repos :
 ╭──────────────────────────────────────────────────────────────╮
 │ ⊕  Que voulez-vous créer ?          Vidéo · 9:16 · 8 s   (→) │
 ╰──────────────────────────────────────────────────────────────╯
Focus ou texte saisi :
 ╭──────────────────────────────────────────────────────────────╮
 │ [▣🧍][▣🧍][▣▶]                                             ✕ │
 │ Texte du prompt sur plusieurs lignes…                        │
 │                                                              │
 │ ⊕                                   Vidéo · 9:16 · 8 s   (→) │
 ╰──────────────────────────────────────────────────────────────╯
```

- Fond **en verre** (`glass`), 28 px de rayon, centré en bas, largeur `min(100% - 2rem, 56rem)`, au-dessus de la grille (on voit les médias à travers). Une marge basse est réservée dans la galerie pour que le dernier rang reste accessible.
- **Le textarea n'a ni bordure ni fond.** Il grandit avec le contenu jusqu'à environ 40 % de la hauteur de l'écran, puis défile.
- Repli à une ligne quand le champ est vide et ne garde pas le focus ; le ✕ vide et replie.
- **Disposition en colonne** : ligne d'ingrédients, puis textarea **sur toute la largeur du composer**, puis ligne d'outils (⊕ à gauche, réglages et envoi à droite). Rien n'est placé à côté du textarea. *(Retour de l'auteur : aujourd'hui le textarea partage la ligne avec le + et les chips, donc il ne prend pas toute la largeur.)*
- **Ingrédients** : **uniquement des miniatures**, sans nom ni chip texte. Carrés de 64 px et 12 px de rayon, au-dessus du texte, avec une pastille de type en bas à droite : 🧍 personnage, 🖼 image, ▶ vidéo, ▦ étape. ✕ au survol ou au focus. Le nom est dans `title` et `aria-label`, pas affiché.
- **⊕** ouvre le sélecteur d'ingrédients existant, restylé : popover en verre, recherche en capsule, onglets en `UiSegmented`, grille de vignettes avec contour blanc pour la sélection. *(Choix de conception)* Le sélecteur gagne un bouton « Importer des fichiers » en tête de grille. `PromptBar` émet un événement `import(files)` que `ProjectView` traite avec `importFiles`, puis il ajoute les médias importés comme ingrédients du prompt en cours, comme dans Flow. Un seul ⊕, pas de menu intermédiaire.
- **Sections où le composer apparaît** *(choix de conception)* : Tout, Vidéos, Générations, Importations, Personnages. Il est absent sur Storyboards, Montages et Corbeille. Les **toasts de file** (`TaskPanel`) et les erreurs restent visibles dans toutes les sections du projet. Sans composer, ils s'ancrent en bas au centre.
- **Pastille de réglages** (`Vidéo · 9:16 · 8 s`) : ouvre un popover en verre avec Type (`data-test="kind"`), Ratio (`ratio`), Durée (`duration`) et, en bas, une section repliable **« Prompt final envoyé à Gemini »** (`final-prompt`).
- **Envoi** : bouton rond blanc avec flèche → (`data-test="generate"`), grisé s'il est désactivé.
- **File de génération** (`TaskPanel`) : petits toasts en verre empilés juste au-dessus du composer. Icône, prompt tronqué, statut et « Annuler » au survol. Le toast « quota » reste visible avec « Reprendre ».
- Les erreurs de soumission s'affichent en toast `danger` au même endroit.

### 5.6 Pages de détail (plein écran)

Gabarit commun `UiTopBar` : `←` + titre à gauche, actions en icônes à droite, action principale en capsule blanche. Le menu latéral reste disponible, replié en rail par défaut sur ces pages.

- **Génération** : média centré en grand sur fond noir. À droite, une colonne sans cadre : statut (badge), miniatures d'ingrédients, prompt (replié à 4 lignes, avec « Voir plus »), « Prompt final » repliable, métadonnées en petit (type · ratio · durée · résolution). Actions dans la barre du haut : Télécharger (icône), ⋯ (Promouvoir en personnage, Ajouter à un montage), et « Relancer » en capsule blanche. Tous les `data-test` sont conservés.
- **Personnage** : image centrée, interrupteur Portrait/Corps en `UiSegmented` (en gardant `data-test="kind-portrait"` / `kind-body`), versions en bande de miniatures sous l'image, champ « Modifier l'image » rendu comme un mini-composer en verre sous la bande. À droite : nom en titre éditable sans bordure, Voix et Infos en textareas sans bordure, Historique en liste aérée (Relancer / Réutiliser au survol). Favori : icône ☆ dans la barre du haut.
- **Storyboard** : barre du haut avec le nom éditable en ligne, le format en `UiSegmented`, ⋯ (Importer / Exporter JSON, Supprimer) et « Créer un montage » en capsule blanche. Les étapes deviennent des cartes `surface` sans bordure, les prises en vignettes, la prise retenue avec un contour blanc. « Ajouter une étape » devient une carte « + » en pointillé très discret.
- **Montage** : lecteur centré sur fond noir, contrôles de lecture centrés en dessous (comme Flow), timeline pleine largeur en bas sur fond `canvas`, clip sélectionné avec un contour blanc. Le panneau du clip sélectionné passe dans une colonne de droite sans cadre. Barre du haut : nom, format, ⋯ (Supprimer) et « Exporter » en capsule blanche. Progression d'export, éléments ignorés et messages en toasts.

### 5.7 Accueil et premier lancement

- **Accueil** : la marque « Atelier » en haut à gauche, « Nouveau projet » en capsule blanche à droite. Grande grille de cartes de projet (couverture plein cadre, nom sur un dégradé en bas, ⋯ au survol pour Renommer / Supprimer, avec les `data-test` conservés).
- **FolderGate** : centré sur fond noir, marque, une phrase, et « Choisir le dossier » en capsule blanche.

### 5.8 Mouvement

- Transitions de 150 à 200 ms (fondu et léger déplacement) sur les survols, popovers, l'ouverture du composer et les toasts.
- Lecture muette des vidéos au survol : comportement actuel conservé.
- Tout est neutralisé avec `prefers-reduced-motion`.

## 6. Ce qui est laissé à l'implémenteur

- La taille exacte de la grille (hauteur de ligne) et les points de rupture responsive.
- Les pictogrammes SVG à ajouter (filtre, ⋯, cœur ou étoile, téléchargement, retour), dessinés dans le style des icônes existantes (trait de 1,75).
- L'ordre des commits, en gardant `npm test` et `npm run build` verts à chaque étape.
- Le découpage en sous-composants (par exemple extraire `GalleryGrid`, `ComposerSettings`).

## 7. Vérification

- `npm test` et `npm run build` verts.
- Passage manuel dans Chrome (extension rechargée) sur chaque écran : accueil, galerie (avec médias, vide, échec, en cours), composer (repos, ouvert, ingrédients, réglages), personnage, génération, storyboard, montage, corbeille, dialogues. Mêmes captures que les références Flow, à comparer côte à côte. Ces références sont dans `docs/superpowers/specs/flow-refs/` : `galerie.webp`, `composer-ouvert.webp`, `editeur-scene.webp`.
- Navigation complète au clavier : les actions au survol sont accessibles au focus, les menus s'ouvrent et se ferment au clavier.
