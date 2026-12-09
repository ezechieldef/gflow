# Vérification manuelle (Chrome)

Automatisé : `npm test` (131 tests), `npm run build`. Ce qui suit ne peut se vérifier que dans Chrome connecté à Gemini.

- [ ] Charger `dist/` ; l'icône ouvre l'app (un seul onglet, réutilisé).
- [ ] Choisir un dossier ; `atelier.sqlite` apparaît dans le Finder.
- [ ] Créer un projet, recharger l'app : le projet est toujours là.
- [ ] Relever les sélecteurs Gemini (voir `docs/gemini-selectors.md`) puis :
  - [ ] Personnage depuis un prompt : portrait puis corps arrivent dans `projects/<id>/characters/<id>/`.
  - [ ] Scène → vidéo avec personnage + scène en ingrédients ; résultat dans la galerie.
  - [ ] Promotion d'une génération en scène.
  - [ ] Fermer l'app pendant une génération, la rouvrir : le média est récupéré.
  - [ ] Révoquer la permission du dossier : la bannière d'erreur apparaît, « Réautoriser » rétablit l'écriture.
  - [ ] Vider le cache de Chrome : le dossier est intact.
- [x] Vidéo en pièce jointe : acceptée par Gemini (constaté) ; `extractFrame` reste inutilisé.

## Test de bout en bout (2026-12-09)

Page de test : `cd dist && python3 -m http.server 5173`, puis `http://localhost:5173/app.html?ext=<id>` (pont par port, `externally_connectable` localhost).
- Génération d'image « Une pomme rouge sur fond blanc » : app → service worker → onglet Gemini → image enregistrée dans le dossier et affichée dans la galerie. **OK**.
- Constaté : une génération créée alors que le service worker ne la connaissait pas (ancienne version de l'extension) reste « en_attente » indéfiniment dans la base. À traiter : réconcilier au démarrage les générations en_attente/en_cours absentes de la file.
- Réconciliation : la génération orpheline est passée en « échec » (« Génération interrompue… ») au rechargement de l'app. **OK**.
- Vidéo « Une pomme rouge qui tourne lentement sur fond blanc » (16:9) : terminée en ~70 s, fichier 1280×720, 10 s, relu depuis le dossier. **OK**.
- Refus : « Mickey Mouse de Disney qui danse… » refusé par Gemini (« …intérêts de fournisseurs de contenu tiers »), tâche en « échec » avec le message et « Relancer ». **OK**. Le texte était suivi de noms d'icônes (`thumb_up…`), corrigé. Un prompt de guerre violente n'a PAS été refusé (vidéo générée).
- Non testé : quota, redémarrage du service worker en cours de tâche.
