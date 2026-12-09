# Atelier — Storyboard et Montage

Complète `2026-12-09-atelier-design.md`. Remplace entièrement la notion de **scène**.

## 1. Intention

Passer de « je génère des clips isolés » à « je construis une vidéo » :

- un **Storyboard** planifie une suite de générations vidéo (étapes, ingrédients, prompts), qu'on lance à la main étape par étape ;
- un **Montage** assemble des vidéos existantes sur une timeline (ordre, rognage, vitesse) et exporte un fichier MP4.

Un bouton relie les deux : depuis un storyboard, « Créer un montage » assemble la prise retenue de chaque étape.

## 2. Objectifs, non-objectifs

**Objectifs**
- Supprimer les scènes (données, écrans, ingrédient).
- Storyboards en nombre illimité par projet, éditables dans l'interface et importables / exportables en JSON validé.
- Génération manuelle d'une étape, relance possible, plusieurs prises conservées, une prise retenue par étape.
- Montages en nombre illimité par projet : ajout de vidéos existantes, réordonnancement, rognage, vitesse par clip (×0,5 à ×3), aperçu, export MP4.

**Non-objectifs (v1)**
- Lancer toutes les étapes d'un storyboard d'un coup.
- Transitions, titres, musique, pistes multiples, images fixes dans un montage.
- Correction de hauteur du son (voir §5.3).
- Utiliser `duration` pour rogner : elle ne sert qu'au prompt.

## 3. Décisions prises avec l'utilisateur

- Les **scènes sont supprimées**, données existantes comprises.
- Deux menus : **Storyboards** et **Montages**, autant qu'on veut de chaque.
- Ingrédients d'une étape : `P@` personnage, `V@` sortie vidéo d'une étape précédente, `IM@` image existante, `VM@` vidéo existante. Tous facultatifs, **10 au maximum** par étape.
- **Gemini accepte des vidéos en entrée** : `V@` et `VM@` sont envoyées telles quelles (pas d'extraction d'image).
- `duration` (secondes) est **facultative** et sert **uniquement** à compléter le prompt.
- Le JSON des étapes est **importable et exportable**, et **validé avant import**.
- Génération **manuelle par étape**, avec relance.
- Vitesse d'un clip : **×0,5 à ×3**, ×1 = normale, réglable clip par clip.
- **Le son est toujours conservé**, quelle que soit la vitesse, **sans correction** : il est simplement accéléré ou ralenti avec la vidéo (la hauteur change naturellement).
- Formats mélangés dans un montage : **bandes noires**.
- **Bouton « Créer un montage »** depuis un storyboard, avec la prise retenue de chaque étape.

## 4. Suppression des scènes

**Migration** (nouvelle entrée de `MIGRATIONS`, `src/storage/db.ts`) :
- `delete from generation_ingredient where type = 'scene'` ;
- `drop table scene` ;
- reconstruction de `generation_ingredient` pour que la contrainte `type` n'accepte plus que `character | asset`.

Les fichiers (assets) qu'utilisaient les scènes **restent** : ce sont des imports ou des générations du projet, visibles dans la galerie. Seules les fiches « scène » disparaissent.

**Code retiré** : `Scene` et `'scene'` dans `types.ts` (`Ingredient`, `TrashKind`, `Usage`), méthodes `*Scene` de `repos.ts` (création, lecture, usages, corbeille, recherche, purge), `SceneView.vue`, `NewSceneDialog.vue`, route `/p/:pid/scene/:sid` et section `scenes`, entrée « Scènes » de la barre latérale, section Scènes de `ProjectView`, onglet Scènes de `IngredientPicker`, branche `scene` de `PromptBar`, `GenerationView` (affichage d'ingrédient, bouton « Promouvoir en scène »), `ingredients.ts` et `build-prompt.ts` (pièce jointe et description de scène), icône `scene` si plus utilisée.

## 5. Conception

### 5.1 Modèle de données

- **storyboard** : id, project_id, nom, format (16:9 | 9:16, défaut 16:9), dates, deleted_at.
- **storyboard_step** : id, storyboard_id, position (ordre d'affichage, à partir de 1), nom, prompt, duration (entier, secondes, null), retained_generation_id (null).
- **storyboard_step_ingredient** : step_id, position, type (`character` | `step` | `image` | `video`), ref_id (null tant que l'emplacement est « à compléter », voir §5.2).
  - `character` → id du personnage ; `step` → id de l'étape source (pas son numéro : un réordonnancement ne casse rien) ; `image` / `video` → id de l'asset.
- **generation** : nouvelle colonne `storyboard_step_id` (null). Une prise = une génération dont `storyboard_step_id` est l'étape.
- **montage** : id, project_id, nom, format (16:9 | 9:16), storyboard_id d'origine (null), dates, deleted_at.
- **montage_clip** : id, montage_id, position, asset_id (vidéo), trim_start, trim_end (secondes, réels, dans la durée de la source), speed (réel, 0,5 à 3).
- **asset.origin** accepte en plus `montage` (fichier exporté). La contrainte `check` impose de reconstruire la table `asset` dans la migration.
- `TrashKind` et `Usage` gagnent `storyboard` et `montage`.

### 5.2 Storyboard

**Écran liste** (menu *Storyboards*) : tuiles avec nom, nombre d'étapes, nombre d'étapes générées ; « + Nouveau storyboard ».

**Écran storyboard** : nom et format en en-tête ; actions *Importer JSON*, *Exporter JSON*, *Créer un montage*. Puis la liste des étapes, chacune en carte :
- numéro, nom, prompt (multiligne), durée facultative ;
- ingrédients sous forme de puces (vignette + libellé), « + » ouvre le sélecteur d'ingrédients existant, avec un onglet *Étapes* qui ne propose que les étapes **précédentes** ;
- prises : vignettes des générations de l'étape avec leur statut ; la prise retenue est marquée ; clic = la retenir ;
- bouton *Générer* (ou *Relancer* s'il existe déjà une prise) ;
- ajouter, supprimer, monter / descendre une étape.

**Règles**
- Toutes les étapes génèrent une **vidéo** au format du storyboard.
- **Maximum 10 ingrédients** par étape (refusé dans l'interface et à l'import).
- `V@` ne peut viser qu'une étape **placée avant**. Un déplacement qui mettrait une étape source après une étape qui l'utilise est refusé, avec un message.
- Supprimer une étape utilisée par `V@` ailleurs : confirmation listant les étapes concernées ; leurs ingrédients `V@` deviennent « à compléter ».
- **Prise retenue** : chaque génération terminée avec succès devient automatiquement la prise retenue (comme les versions de personnage) ; l'utilisateur peut revenir à une autre en un clic. Les prises en échec restent visibles avec leur erreur.

**Génération d'une étape**
- Bloquée, avec message, si : un ingrédient est « à compléter » ; une étape visée par `V@` n'a pas de prise retenue ; plus de **10 fichiers** seraient joints (un personnage compte pour 1 ou 2 fichiers : portrait, corps) ; ni prompt ni ingrédient.
- Sinon, on passe par le service de génération existant : `V@` est résolu en l'**asset vidéo de la prise retenue** de l'étape source et enregistré comme ingrédient `asset` de la génération ; `P@` → `character` ; `IM@` / `VM@` → `asset`. La génération porte `storyboard_step_id`.
- Prompt final : comme aujourd'hui (§5.4 de la spec principale), l'en-tête des pièces jointes indiquant leur nature (« Image 1 : Sandrine (portrait). Vidéo 2 : sortie de l'étape 1 “Arrivée” »), puis le prompt de l'étape, la consigne « Génère une vidéo 16:9 » et, si `duration` est renseignée, « Durée souhaitée : X secondes. ». Le prompt final reste affiché et modifiable avant l'envoi.

**Étapes « à revoir »** : une étape est marquée *à revoir* quand sa prise retenue a été générée à partir d'une vidéo `V@` qui n'est plus la prise retenue de l'étape source. Calculé (pas stocké) en comparant l'asset enregistré dans `generation_ingredient` à la prise retenue actuelle. Simple indication, aucune relance automatique.

### 5.3 Format JSON des étapes

Racine : un **tableau d'étapes**. Exemple :

```json
[
  { "step": 1, "name": "Arrivée", "ingredients": ["P@Sandrine", "IM@3f2a…"], "prompt": "Sandrine entre dans la cour…", "duration": 8 },
  { "step": 2, "name": "Rencontre", "ingredients": ["P@Sandrine", "P@Marc", "V@1"], "prompt": "…" }
]
```

| Champ | Obligatoire | Règle |
|---|---|---|
| `step` | oui | entier ≥ 1, unique ; les étapes sont rangées par `step` croissant |
| `name` | non | texte ; défaut « Étape N » |
| `prompt` | oui | texte (peut être vide si au moins un ingrédient) |
| `ingredients` | non | tableau de 0 à 10 jetons |
| `duration` | non | entier > 0, en secondes |

Jetons d'ingrédient :
- `P@<nom>` : personnage du projet, nom comparé sans tenir compte de la casse ni des espaces en trop ; les accolades `P@{nom}` sont tolérées.
- `V@<n>` : sortie de l'étape dont `step` vaut `n`, qui doit être **strictement inférieur** à l'étape courante.
- `IM@<id>` : asset image du projet. `VM@<id>` : asset vidéo du projet.

**Validation à l'import** (avant toute écriture), avec un rapport d'erreurs localisées (« Étape 3, ingrédient 2 : … ») :
- **Erreurs bloquantes** : JSON illisible ; racine qui n'est pas un tableau ; champ obligatoire absent ou mal typé ; `step` en double ; plus de 10 ingrédients ; jeton de forme inconnue ; `V@` vers une étape absente, égale ou postérieure ; champ inconnu.
- **Références introuvables** (personnage inconnu ou ambigu, asset absent ou du mauvais type) : listées dans le rapport ; l'utilisateur peut **importer quand même**, ces ingrédients deviennent des emplacements « à compléter » à choisir dans l'interface.
- Import dans un storyboard existant : **remplace** ses étapes (confirmation si des prises existent : les générations restent dans la galerie mais ne sont plus rattachées). Import depuis la liste : crée un nouveau storyboard.

**Export** : même format ; `step` = position ; `P@` avec le nom du personnage ; `IM@` / `VM@` avec l'id de l'asset ; `V@` avec la position de l'étape source ; les emplacements « à compléter » sont omis. Fichier téléchargé `<nom du storyboard>.json`.

### 5.4 Montage

**Écran liste** (menu *Montages*) : tuiles avec nom, durée totale, nombre de clips ; « + Nouveau montage ».

**Écran montage**
- **Lecteur** au format du montage (bandes noires pour les clips d'un autre format), lecture / pause, position et durée totale.
- **Timeline** horizontale : un bloc par clip, largeur proportionnelle à sa durée effective `(trim_end − trim_start) / speed`, vignette et vitesse affichées ; glisser pour réordonner ; poignées gauche / droite pour rogner ; tête de lecture déplaçable.
- **Panneau du clip sélectionné** : début et fin (numériques), vitesse (curseur ×0,5 à ×3 par pas de 0,05, plus champ numérique, bouton « ×1 »), dupliquer, retirer.
- **+ Ajouter** : sélecteur des vidéos du projet (générations, imports, exports). Une même vidéo peut être ajoutée plusieurs fois. Ajout en fin de timeline, sans rognage, à ×1.
- Depuis le détail d'une génération vidéo : action « Ajouter à un montage » (montage existant ou nouveau).
- **Exporter** : barre de progression, annulable.

**Aperçu** : un `<video>` par clip enchaîné ; `playbackRate = speed`, `preservesPitch = false` pour que le son de l'aperçu corresponde à l'export ; lecture de `trim_start` à `trim_end` puis clip suivant.

**Export** (dans le navigateur, sans serveur)
- WebCodecs pour décoder et encoder, avec une bibliothèque de lecture / écriture MP4 (ex. *mediabunny*) : vidéo H.264, audio AAC.
- Taille de sortie : format du montage, petit côté = le plus grand petit côté parmi les clips (720 si tous sont en 720p), plafonné à 1080 ; chaque clip est mis à l'échelle pour tenir entier et centré, fond noir.
- Images par seconde : celles du premier clip (30 par défaut si inconnu) ; les images sont reprises au temps `trim_start + t × speed`.
- **Son** : la portion rognée est rééchantillonnée d'un facteur `speed` (lecture plus rapide ou plus lente, hauteur modifiée naturellement, aucun effet). Un clip sans piste audio produit du silence sur sa durée.
- Résultat écrit dans `exports/<nom du montage>.mp4` du projet (suffixe si le nom existe), enregistré comme asset `origin = montage`, donc réutilisable (galerie, ingrédient `VM@`, autre montage).

**Créer un montage depuis un storyboard** : nouveau montage nommé d'après le storyboard, au même format, avec la prise retenue de chaque étape dans l'ordre, sans rognage, à ×1 ; les étapes sans prise retenue sont ignorées et signalées. Ouvre ensuite l'écran du montage.

### 5.5 Navigation et corbeille

- Barre latérale du projet : *Tout*, *Personnages*, *Storyboards*, *Montages*, *Générations*, *Importations* (et *Corbeille*).
- Routes : `/p/:pid/storyboards`, `/p/:pid/storyboard/:sbid`, `/p/:pid/montages`, `/p/:pid/montage/:mid`.
- Storyboards et montages vont à la corbeille et se restaurent comme le reste.
- Supprimer un asset utilisé par une étape (`IM@` / `VM@`) ou un clip de montage déclenche l'avertissement d'usages existant.

## 6. Choix faits par Claude (à valider)

- Limite de 10 : **10 ingrédients** dans le JSON et l'interface, **et 10 fichiers** au moment de générer (un personnage = jusqu'à 2 fichiers).
- Étapes dépendantes signalées **« à revoir »** après le changement de prise retenue d'une étape source, sans relance automatique.
- Dernière prise réussie = **prise retenue automatiquement**.
- Références introuvables à l'import : **non bloquantes**, deviennent « à compléter ».
- Import dans un storyboard existant : **remplace** les étapes.
- Champs inconnus dans le JSON : **refusés**.
- Export MP4 : H.264 + AAC via WebCodecs, enregistré comme asset du projet.
- Un montage ne contient que des vidéos (pas d'images fixes) ; la vitesse n'existe que dans un montage.
- Taille de sortie de l'export : petit côté = le plus grand petit côté des clips, plafonné à 1080.

## 7. Laissé au constructeur

- Joindre une vidéo dans Gemini (`gemini-adapter.ts`) : vérifier que le champ fichier accepte les vidéos générées et ajuster le délai d'envoi (taille des fichiers).
- Choix précis de la bibliothèque MP4 et du rééchantillonnage audio (ex. `OfflineAudioContext` avec `playbackRate`).
- Détails d'interaction de la timeline (zoom, magnétisme).
- Tests : validation / import / export JSON, résolution des ingrédients, calcul « à revoir », calcul des durées et du temps source d'un clip, migration — unitaires ; aperçu et export vérifiés à la main dans Chrome.
