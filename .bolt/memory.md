# Project memory

## Product intent & audience

- **Biscuit Vanille Studio** : configurateur web d'emporte-pièces imprimables en 3D pour un public artisanal / pâtisserie.
- **Parcours cible** inspiré de Cutties (cutties.fr) : import d'image → emporte-pièce généré automatiquement → tampon optionnel → visualisation 3D → téléchargement STL. Aucune correction manuelle demandée au client ; le moteur **adapte automatiquement la géométrie** au lieu de refuser, tout en préservant le dessin original.

## Brand personality & voice

- Élégant, doux, professionnel, artisanal. Tagline : « L'atelier de vos emporte-pièces imprimables en 3D ».

## Visual design & UX direction

- Palette : crème/beige, brun doux, caramel (actions primaires), vieux rose poudré (accents, focus, boutons IA). Thèmes clair + sombre via variables CSS (noms inchangés).
- Typo : serif douce pour titres, sans lisible pour le corps, chargée via `index.html`.
- Interface simplifiée (volet D) en place : bouton « Télécharger le STL » + accès « Réglages » sous l'aperçu 3D ; section « Réglages avancés » repliée par défaut, sections clés ouvertes ; rien n'a été supprimé.

## Decisions, constraints & rationale

- Contraintes permanentes : ne rien supprimer (outils, réglages, import/export, revue guidée), compatibilité STL préservée, ne pas modifier le moteur 3D interne ni l'export STL.
- **Plan global en 4 volets : validé par l'utilisateur, puis implémenté et vérifié** (tests, types, build OK).
  - **A — Import auto** : détection automatique dessin contrasté vs photo dans `handleFileUpload` ; dessin → génération 3D immédiate ; photo → préparation guidée existante présentée comme confirmation. Nouveau préréglage « Automatique » par défaut, sélecteur manuel replié dans « Options d'importation » (libellés et étiquette « Préréglage de vectorisation » conservés pour les tests). Échec d'analyse → repli « Dessin contrasté ». Même détection appliquée à la revectorisation. Validation de fichier (>10 Mo) protégée dans le bloc géré pour afficher l'erreur proprement.
  - **B — Adaptation auto des détails fins** : recette enveloppante au-dessus de la recette cutter (moteur intact) ; réessais max 6 : angle d'inclinaison 7→5→3→0° puis épaisseur jusqu'aux planchers (0,8 mm puis 0,4 mm). Dimensions client jamais modifiées. Message discret d'ajustement, annulable via Annuler, réinitialisé à chaque import/session. Détail < 0,4 mm : erreur claire en français, aucun STL défectueux.
  - **C — Profil effilé par défaut** : nouveau profil « Effilé » (paroi tranchante 0,8 mm, évasement 10°) = défaut des nouveaux projets ; profils Fin/Standard/Robuste conservés. Aucun ID de profil stocké dans les projets (profils déduits des valeurs) → projets existants inchangés.
- Performance : classifieur et module d'adaptation chargés dynamiquement pour respecter le budget de bundle principal (200 Ko ; build à 197 Ko). Le wrapper évite tout import statique de la recette cutter (moteur lourd).
- Tooling : pnpm obligatoire (npm install échoue). Suite : 1 260 tests verts.
- Tests : l'étoile de la bibliothèque génère désormais une pièce ; vraies erreurs (forme vide, fichier corrompu, détail < 0,4 mm) toujours signalées ; avertissement « trop fine » retiré pour 0,8 mm (plancher qualité voulu). Snapshots défauts/profils mis à jour.
- ⚠️ Connu : la suite de tests complète peut montrer des échecs variables sous forte parallélisation (charge préexistante, indépendant du code) — chaque fichier passe isolé ou sans parallélisme.

## Open questions & assumptions

- Modernisation menus/layout (anciennement en attente) : potentiellement couverte par le volet D — à confirmer si d'autres retouches visuelles sont attendues.
- Aucune authentification ni stockage sécurisé impliqué dans ce projet (à confirmer).