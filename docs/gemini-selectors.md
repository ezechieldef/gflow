# Sélecteurs Gemini

Tous les sélecteurs et textes de reconnaissance sont dans `src/gemini/gemini-adapter.ts` (`SELECTORS`, `TEXTS`).

**Dernier relevé réel : 2026-12-09**, gemini.google.com en français (modèle « Neon »), Chrome connecté. Les classes CSS sont obfusquées (`x9f619 …`) : on n'utilise que `data-test-id`, `aria-label` et les rôles.

## Relevé

| Élément | Repère retenu |
|---|---|
| Champ de saisie | `[data-test-id="prompt-input"]` (div `contenteditable`, `role=textbox`). La saisie doit passer par `execCommand('insertText')` ; modifier le DOM seul ne suffit pas. |
| Bouton Envoyer | `[data-test-id="send-button"]`, `aria-label="Envoyer un message"` |
| Menu « + » | `button[aria-label*="menu de saisie"]` ; items `role=menuitem` (Importer des fichiers) et `role=menuitemcheckbox` (« Créer des images », « Créez des vidéos » — attention : **Créez**) |
| Mode image | cocher « Créer des images » : l'écran passe en mode image (chip « Images » dans le composer, bouton « Format ») |
| Fichiers joints | plusieurs `<input type=file>` cachés existent déjà ; celui sans `accept` et `multiple` accepte tout. Assigner `input.files` puis `change` : la vignette apparaît (vérifié). |
| Réponse | `[data-test-id="model-response"]` ; requête `[data-test-id="user-query"]` ; génération en cours : `[data-test-id="stop-button"]` |
| Image résultat | `model-response img[src*="gg-dl"]` — URL `https://lh3.google.com/gg-dl/…=s2048-rw` (2048×2048 pour 1:1), boutons « Télécharger en taille réelle », « Animer l'image » |
| Vidéo résultat | `model-response video[src]` — URL `https://contribution.usercontent.google.com/download?c=…`, bouton `[data-test-id="download-button"]`, texte « Votre vidéo est prête ! » |
| Refus | texte de la réponse : « Je ne peux pas créer ce type de vidéo. Puis-je vous aider avec autre chose ? » |
| Format | **vidéo (relevé 2026-12-10)** : une fois le mode choisi, deux pastilles sous le champ : « Paysage ▲ » (orientation courante) → menu titré « Format » : « Paysage (16:9) » ✓ / « Portrait (9:16) », et une pastille « Format ». Le prompt seul ne fixe pas l'orientation : l'adaptateur (`selectRatio`, `RATIO_UI`) choisit l'option ; en vidéo 9:16, l'échec de la sélection arrête la génération. **Image** : pastille « Format » (1:1, 9:16, 3:4, 4:3, 16:9), non relevée en détail. |
| Discussion temporaire | **non relevé** : `TEXTS.temporaryChat` (`/discussion temporaire|temporary chat/`) est cherché dans `aria-label`, `mattooltip` ou le texte des boutons/menus ; déjà actif si `aria-pressed`/`aria-checked` vaut `true`. Activée par défaut, désactivable dans Réglages. |
| Quota | **non relevé** (aucun quota atteint pendant le relevé) : les motifs de `TEXTS.quota` sont des candidats |

## Constats importants

- `fetch()` sur les URL des médias depuis la page Gemini échoue (CORS) ; le canvas est « tainted ». Le téléchargement se fait donc **dans le service worker** (`host_permissions` sur `lh3.google.com`, `*.googleusercontent.com`, `*.usercontent.google.com`). Ce chemin n'a pas pu être testé de bout en bout sans charger l'extension.
- Une vidéo en pièce jointe est acceptée par Gemini (visible dans une discussion existante) : pas besoin de la retombée « image extraite ».
- La sélection du mode image change l'écran (nouveau composer) : l'adaptateur re-cherche les éléments à chaque étape.
- Pendant ce relevé, un prompt de test a créé la discussion « Red Apple Prompt » dans votre historique Gemini (supprimable).

## À vérifier avec l'extension chargée

- [ ] Discussion temporaire : le bouton est trouvé, la discussion n'apparaît pas dans l'historique, et l'image/la vidéo se génèrent bien dans ce mode (sinon décocher le réglage et corriger `TEXTS.temporaryChat`)
- [ ] Format : vidéo 9:16 et 16:9 choisis dans la pastille ; image 1:1 / 3:4 / 4:3 via la pastille « Format » (les roles réels des options ne sont pas relevés : `RATIO_UI.menuOptions`)
- [ ] Image seule, de bout en bout (y compris le téléchargement par le service worker)
- [ ] Image avec 2 références
- [ ] Vidéo (mode « Créez des vidéos », saisie, délai)
- [ ] Refus volontaire
- [ ] Texte réel d'un quota atteint → mettre à jour `TEXTS.quota`
- [ ] Onglet fermé en cours de route
