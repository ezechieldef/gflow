# Sélecteurs Gemini

Tous les sélecteurs et textes de reconnaissance sont dans `src/gemini/gemini-adapter.ts` (`SELECTORS`, `TEXTS`).

**État : à relever.** Les valeurs actuelles sont des candidats écrits sans accès à une session Gemini connectée.
Date du dernier relevé réel : _aucun_.

## Procédure de relevé (Chrome connecté à gemini.google.com)

1. Ouvrir `https://gemini.google.com/app`, inspecter le champ de saisie, le bouton Envoyer, le menu « + » / import de fichiers, l'outil de création d'images / de vidéos.
2. Lancer une génération et inspecter l'élément média résultat (balise `img`/`video`, `src`).
3. Provoquer un refus (demande interdite) et noter le texte ; relever le texte de quota si possible.
4. Mettre à jour `SELECTORS` / `TEXTS`, puis noter ici la date et les valeurs retenues.

## Vérifications manuelles (à cocher)

- [ ] Image seule
- [ ] Image avec 2 références
- [ ] Vidéo
- [ ] Refus volontaire
- [ ] Onglet fermé en cours de route
- [ ] Vidéo en pièce jointe acceptée ? (sinon : image extraite)
