# Project memory

## Product intent & audience

- **Biscuit Vanille Studio** : configurateur web d'emporte-pièces imprimables en 3D pour un public artisanal / pâtisserie.
- **Parcours cible** inspiré de Cutties (cutties.fr) : import d'image → emporte-pièce généré automatiquement → tampon optionnel → visualisation 3D → téléchargement STL. Aucune correction manuelle demandée au client ; le moteur **adapte automatiquement la géométrie** au lieu de refuser, tout en préservant le dessin original.

## Brand personality & voice

- Élégant, doux, professionnel, artisanal. Tagline : « L'atelier de vos emporte-pièces imprimables en 3D ».

## Visual design & UX direction

- Palette : crème/beige, brun doux, caramel (actions primaires), vieux rose poudré (accents, focus, boutons IA). Thèmes clair + sombre via variables CSS (noms inchangés).
- Typo : serif douce pour titres, sans lisible pour le corps, chargée via `index.html`.
- Interface simplifiée (volet D) en place : bouton « Télécharger le STL » + accès « Réglages » sous l'aperçu 3D ; « Réglages avancés » replié par défaut, sections clés ouvertes ; rien n'a été supprimé.

## Decisions, constraints & rationale

- Contraintes permanentes : ne rien supprimer (outils, réglages, import/export, revue guidée), compatibilité STL préservée, ne pas modifier le moteur 3D interne ni l'export STL. Interdictions client : ne pas contourner les erreurs, ne pas remplacer les silhouettes complexes par des formes simples.
- **Plan en 4 volets (A–D) : validé, implémenté, vérifié** (tests, types, build OK).
  - **A — Import auto** : détection dessin contrasté vs photo dans `handleFileUpload` ; préréglage « Automatique » par défaut, manuel replié dans « Options d'importation ». Échec d'analyse → repli « Dessin contrasté ». Revectorisation soumise à la même détection.
  - **B — Adaptation auto** : recette enveloppante au-dessus de la recette cutter (moteur intact) ; réessais max 6 : inclinaison 7→5→3→0° puis épaisseur (0,8 puis 0,4 mm). Dimensions client jamais modifiées ; message d'ajustement annulable.
  - **C — Profil effilé par défaut** : paroi tranchante 0,8 mm, évasement 10° ; profils Fin/Standard/Robuste conservés ; profils déduits des valeurs (aucun ID stocké) → projets existants inchangés.
- Performance : classifieur et adaptation chargés dynamiquement (budget bundle 200 Ko ; build à 197 Ko). Wrapper sans import statique de la recette cutter.
- Tooling : pnpm obligatoire (npm échoue). ~1 260 tests verts. Échecs variables sous forte parallélisation (préexistant) — chaque fichier passe isolé.
- **Bug « boule de Noël » (ouvert, cause identifiée)** : erreur « The polygon offset changes topology between height layers ». Cause : avec le profil effilé, la paroi du haut (~5 mm après évasement 10°) ferme/scinde des contours fins (anneau, col) → différence de nombre de contours entre couches ; la garde du moteur bloque. L'adaptation (volet B) ne réagit pas encore à ce type d'échec. **Correction proposée (en attente d'OK client)** : étendre les réessais automatiques à ce cas — réduire l'angle par paliers (10→7→5→3→0°) puis l'épaisseur, même limite de 6 tentatives.
- **Bug silhouette (jack.png, chien noir sur fond clair — ouvert, cause identifiée)** : le traceur produit toutes les zones y compris le fond (grand rectangle) ; le moteur génère une paroi par contour → le rectangle masque la silhouette. Devenu central depuis le volet A (les dessins N&B vont vers ce traçage). **Correction proposée (en attente d'OK client)** : étape de sélection du sujet après vectorisation — identifier le contour de fond (contient tous les autres, couvre l'image), le retirer avant génération ; formes multiples volontaires conservées, préparation photo guidée inchangée.
- Mode de travail client exigé : analyser et **présenter causes + corrections avant toute modification du code**.

## Open questions & assumptions

- Attente de validation client pour les corrections des deux bugs (topologie effilé ; suppression du contour de fond).
- La modernisation menus/layout est possiblement couverte par le volet D — à confirmer si d'autres retouches visuelles sont attendues.
- Aucune authentification ni stockage sécurisé impliqué dans ce projet (à confirmer).