# Atelier — conception

*Nom de travail. Date : 2026-12-09.*

## 1. Intention

L'utilisateur produit des vidéos courtes de fiction avec personnages récurrents (série « BAYLO », cas et épisodes) dans **Google Flow**. Flow fonctionne par crédits, qui deviennent le facteur limitant. Or son abonnement Gemini lui permet de générer images (Nano Banana) et vidéos (Veo) directement dans **l'app web Gemini** (gemini.google.com), et il a vérifié que Gemini respecte bien un prompt accompagné d'images de référence (« ingrédients »).

**Atelier** reprend l'organisation de travail de Flow (projets, personnages, scènes, prompts avec ingrédients, galerie) dans un outil local à lui, et délègue chaque génération à Gemini dans son propre Chrome, où il est déjà connecté.

**Succès** : il peut créer et réutiliser ses personnages et scènes, composer un prompt avec ingrédients, lancer une génération image ou vidéo, et retrouver le résultat rangé dans le projet — sans passer par Flow et sans manipulation manuelle dans Gemini.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs (v1)**
- Projets contenant personnages, scènes et générations.
- Personnages façon Flow : nom, image Portrait, image Corps, infos, description de voix, historique des prompts.
- Scènes réutilisables : une image ou une vidéo + une description.
- Compositeur de prompt avec ingrédients (personnages, scènes, images/vidéos importées ou issues de la galerie).
- Génération image et vidéo via Gemini, pilotée par l'extension, résultat téléchargé et enregistré automatiquement.
- Galerie des générations, avec « promouvoir en personnage / en scène » et « relancer ».

**Non-objectifs (v1)**
- Épisodes, montage, timeline.
- Voix réelles/clonées (la voix n'est qu'une description textuelle).
- Multi-utilisateur, synchronisation cloud, navigateur autre que Chrome.
- Génération en masse / file d'attente parallèle.

**Anti-objectifs (échec même si « ça marche »)**
- Données enfermées dans le navigateur, invisibles depuis le Finder, perdues si on vide Chrome.
- Devoir lancer un serveur ou une commande pour utiliser l'app.
- Automatisation agressive de Gemini (rafales, parallélisme) qui mettrait le compte Google en risque.

## 3. Contraintes

- **Chrome uniquement**, extension Manifest V3.
- **Aucun serveur** : l'app est une page de l'extension (`chrome-extension://<id>/app.html`), ouverte en cliquant sur l'icône.
- **Stockage sur disque dans un dossier choisi par l'utilisateur** (File System Access API, `showDirectoryPicker`). Le handle du dossier est conservé dans IndexedDB ; Chrome peut redemander la permission (un clic) à l'ouverture.
- **Gemini est une interface grand public** sans API : l'automatisation repose sur le DOM de gemini.google.com, qui peut changer. Les sélecteurs doivent être isolés dans un seul module facile à mettre à jour.
- **Quotas Gemini** de l'abonnement : une génération à la fois, cadence humaine.
- Une génération vidéo prend plusieurs minutes.
- Vue 3 (préférence de l'utilisateur).

## 4. Approches envisagées

| | Approche | Compromis |
|---|---|---|
| **A (retenue)** | App Vue embarquée dans l'extension Chrome ; base SQLite + médias écrits dans un dossier du disque via File System Access | Rien à démarrer, fichiers réels et sauvegardables, pas de pont app↔extension. Chrome seul ; permission du dossier parfois redemandée. |
| B | Tout dans le navigateur (IndexedDB / OPFS) | Pas de serveur, gros quota, mais données invisibles et perdues si on vide Chrome. |
| C | Petit serveur local Node + SQLite + extension | Robuste et classique, mais un serveur à faire tourner et une pièce de plus, sans gain pour un usage personnel. |

L'utilisateur a choisi **A**.

## 5. Architecture

```
Extension Chrome (MV3)
├── app.html  ── App Vue 3 (Vite) : projets, personnages, scènes, compositeur, galerie
│                └── couche stockage : sql.js (SQLite WASM) + File System Access
├── service worker ── orchestre les tâches de génération, gère les onglets Gemini
└── content script gemini.google.com ── remplit le chat, joint les fichiers,
                                         envoie, détecte la fin, récupère le média
```

### 5.1 Stockage

Dossier choisi par l'utilisateur, par exemple `~/Atelier/` :

```
Atelier/
├── atelier.sqlite
└── projects/<project-id>/
    ├── characters/<character-id>/portrait-<n>.png, body-<n>.png
    ├── scenes/<scene-id>/...
    ├── generations/<generation-id>.png|.mp4
    └── imports/<asset-id>.<ext>
```

- **sql.js** charge `atelier.sqlite` en mémoire au démarrage ; chaque écriture est réécrite sur disque (écriture atomique : fichier temporaire puis remplacement, avec debounce court). La base ne contient que des métadonnées : elle reste petite.
- Les médias sont de vrais fichiers ; la base stocke leur chemin relatif.
- Au premier lancement : écran « Choisir le dossier de l'Atelier ». Si le dossier contient déjà `atelier.sqlite`, on le rouvre (permet de déplacer / restaurer).

### 5.2 Modèle de données

- **project** : id, nom, date de création, dernière modification.
- **asset** : un fichier média du projet. id, project_id, type (image | video), chemin, mime, largeur/hauteur/durée si connues, origine (import | generation), date.
- **character** : id, project_id, nom, infos (texte libre), voix (texte), portrait_asset_id, body_asset_id, favori.
- **scene** : id, project_id, nom, description, asset_id (image ou vidéo).
- **generation** : id, project_id, type (image | video), prompt (texte saisi), prompt_final (texte réellement envoyé à Gemini), réglages (format, etc.), statut (en_attente | en_cours | terminée | échec | annulée), message d'erreur, asset_id résultat, dates, lien vers la conversation Gemini si récupérable, cible optionnelle (ex. « portrait du personnage X »).
- **generation_ingredient** : generation_id, type (character | scene | asset), ref_id, ordre.

L'historique des prompts d'un personnage = les générations dont la cible est ce personnage.

### 5.3 Écrans

- **Accueil** : liste des projets, créer / renommer / supprimer.
- **Projet** — barre latérale façon Flow : *Tout*, *Personnages*, *Scènes*, *Générations*, *Importations* ; barre de prompt en bas, toujours visible.
- **Fiche personnage** : nom, voix, infos à gauche ; image au centre avec bascule Portrait / Corps ; historique des prompts à droite (relancer, réutiliser) ; champ « Que voulez-vous modifier ? » qui génère une nouvelle version avec l'image actuelle comme ingrédient.
- **Nouveau personnage** : à partir d'un prompt (génère le portrait, puis le corps en réutilisant le portrait comme référence), d'une image importée, ou d'une image du projet.
- **Fiche scène** : nom, description, média.
- **Compositeur (barre de prompt)** : texte + bouton « + » ouvrant un sélecteur d'ingrédients avec recherche et filtres (Personnages, Scènes, Images, Vidéos, Importations) ; réglages : Image / Vidéo, 16:9 / 9:16 ; bouton Générer.
- **Galerie / détail d'une génération** : média, prompt, ingrédients, statut ; actions Relancer, Télécharger, Promouvoir en personnage / en scène, Supprimer.
- **Panneau des tâches** : génération en cours et file d'attente, avec statut et bouton Annuler.

### 5.4 Construction du prompt envoyé

Le **prompt final** assemble :
1. un en-tête listant les références jointes dans l'ordre (« Image 1 : Sandrine (portrait). Image 2 : Sandrine (corps). Image 3 : scène “Cour de la maison” »), avec l'infos et la voix de chaque personnage ;
2. la description de chaque scène utilisée ;
3. le texte saisi par l'utilisateur ;
4. une consigne de format (« Génère une image 9:16 » / « Génère une vidéo 16:9 »).

Le prompt final est affiché (repliable) avant l'envoi et modifiable ; il est stocké tel qu'envoyé.

Images jointes par personnage : portrait et corps (s'ils existent). Pour une scène vidéo ou un asset vidéo utilisé comme ingrédient, on joint la vidéo si Gemini l'accepte, sinon une image extraite (voir §7).

### 5.5 Déroulé d'une génération

1. L'app crée la ligne *generation* (statut en_attente) et l'envoie au service worker.
2. Le service worker traite **une tâche à la fois** : ouvre un **nouvel onglet** `gemini.google.com/app` (nouveau chat), en arrière-plan.
3. Le content script attend que l'interface soit prête, choisit le mode adéquat (outil image ou vidéo si Gemini l'exige), joint les fichiers (lus dans le dossier par l'app, transmis au content script, injectés dans le champ fichier via `DataTransfer`), colle le prompt final, envoie.
4. Il surveille la réponse jusqu'à l'apparition du média ou d'un message d'erreur/refus/quota. Délai maximal : ~3 min pour une image, ~15 min pour une vidéo (réglables).
5. Il récupère le média (téléchargement de l'URL du média depuis la page, ou bouton de téléchargement de Gemini intercepté via `chrome.downloads`), le renvoie à l'app.
6. L'app écrit le fichier dans `generations/`, crée l'asset, passe la génération en *terminée*, l'affiche dans la galerie et dans la fiche cible le cas échéant.
7. L'onglet Gemini est fermé (option : le laisser ouvert pour inspecter).

En cas d'échec : statut *échec* + message lisible (« Gemini a refusé : … », « quota atteint », « interface Gemini non reconnue ») et bouton Relancer. L'onglet est laissé ouvert pour que l'utilisateur voie ce qui s'est passé.

L'app doit rester ouverte pendant une génération (c'est elle qui écrit sur le disque) ; si elle est fermée, la tâche termine et le média est conservé temporairement par l'extension jusqu'à la prochaine ouverture de l'app.

## 6. Décisions prises avec l'utilisateur

- Génère **images et vidéos**.
- Passe par une **extension Chrome** ; approche **A** (app dans l'extension, fichiers sur disque, pas de serveur).
- **Vue 3**.
- Organisation en **projets** (pas d'épisodes).
- **Scènes** réutilisables (image ou vidéo + description), utilisables comme ingrédients pour d'autres vidéos ou scènes.
- **Voix** = description textuelle injectée dans le prompt.
- **Galerie** avec promotion en personnage / scène.
- Gemini accepte prompt + images de référence en un seul message (constaté par l'utilisateur).

## 6 bis. Choix faits par Claude (à valider par l'utilisateur)

- **Versions des personnages** : chaque génération ciblant le portrait ou le corps crée une nouvelle version, qui devient automatiquement l'image courante ; toutes les versions restent dans l'historique et l'on peut revenir à une ancienne en un clic (comme dans Flow). Données : table `character_image` (character_id, kind portrait|body, asset_id, date) ; `portrait_asset_id` / `body_asset_id` pointent sur la version courante.
- **Nouveau personnage à partir d'un prompt** : le portrait est généré, puis le corps est lancé automatiquement avec le portrait en référence. L'utilisateur peut relancer l'un ou l'autre.
- **Format non respecté par Gemini** : on accepte le résultat tel quel ; l'app détecte le ratio réel et affiche un badge « format différent » avec Relancer. Pas de recadrage local en v1 (évite ffmpeg.wasm).
- **Suppression** : rien n'est effacé définitivement par l'app. Les fichiers supprimés sont déplacés dans `Atelier/.corbeille/` et les lignes marquées supprimées ; une vue *Corbeille* permet de restaurer ou de vider (confirmation). Un asset encore utilisé par un personnage, une scène ou une génération ne peut pas être supprimé sans avertissement listant ses usages.
- **Quota Gemini atteint** : la file entière est mise en pause (pas d'échec en cascade) avec un message ; l'utilisateur reprend quand il veut.
- **Modèle Gemini** : on utilise le modèle par défaut proposé par Gemini pour l'image / la vidéo ; le choix du modèle est hors v1.

## 7. Laissé au constructeur

- Sélecteurs DOM de Gemini et la manière exacte de choisir le mode image / vidéo : à relever dans l'interface réelle au moment du développement, isolés dans un module `gemini-adapter`.
- Méthode de récupération du média (URL directe vs bouton Télécharger) selon ce qui fonctionne de façon fiable.
- Si Gemini n'accepte pas une vidéo en pièce jointe : extraire une image (première ou dernière frame) côté app.
- Librairie UI / style (sombre, inspiré de Flow, sans copier sa marque).
- Outillage de build de l'extension (Vite + plugin CRX ou équivalent).
- Stratégie exacte de debounce/atomicité de l'écriture SQLite.
- Tests : logique de stockage et de construction du prompt testées unitairement ; l'adaptateur Gemini vérifié à la main dans Chrome.
