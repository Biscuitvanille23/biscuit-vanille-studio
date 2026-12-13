# Project memory

## Product intent & audience

- **Biscuit Vanille Studio** (ex « Cookie Cutter Designer ») : configurateur web d'emporte-pièces imprimables en 3D pour un public artisanal / pâtisserie.
- **Objectif principal clarifié** : reproduire le parcours de Cutties (https://cutties.fr/studio/create/cookie-cutter/) — import d'image → emporte-pièce généré automatiquement → tampon optionnel → taille/paramètres → visualisation 3D → téléchargement STL. Aucune correction manuelle du dessin demandée au client.
- Attente clé : le moteur **adapte automatiquement la géométrie** (détails fins) au lieu de refuser, tout en préservant le dessin original.
- Démarche itérative avec validation utilisateur avant chaque phase ; analyse/plan exigés avant tout code.

## Brand personality & voice

- Élégant, doux, professionnel, artisanal. Tagline : « L'atelier de vos emporte-pièces imprimables en 3D ».

## Visual design & UX direction

- Palette : crème/beige, brun doux, caramel (actions primaires), vieux rose poudré (accents, focus, boutons IA). Thèmes clair + sombre via variables CSS (noms inchangés).
- Typo : serif douce pour titres, sans lisible pour le corps, chargée via `index.html`.
- **UX cible (à venir, phase 2)** : après import, aperçu 3D immédiat + panneau minimal (taille, tampon, télécharger STL) ; les réglages avancés actuels restent accessibles dans une section repliée — rien n'est supprimé.

## Decisions, constraints & rationale

- Contraintes permanentes : ne rien supprimer (outils, réglages, import/export), compatibilité STL préservée, ne pas modifier le moteur 3D interne ni l'export STL.
- **Plan validé côté assistant (non encore implémenté)** — adaptation auto des détails fins par couche d'orchestration au-dessus du moteur :
  - Planchers imprimables (buse 0,4 mm) : 0,4 mm dur, 0,8 mm qualité (cible prioritaire).
  - Ordre de réessai : angle d'inclinaison par paliers (7→5→3→0°) puis épaisseur, max 6 tentatives ; dimensions client (taille cible) jamais modifiées, contrôle à ±0,1 mm.
  - Détail < 0,4 mm : erreur claire en français conservée, aucun STL défectueux ; message discret informant des ajustements auto, annulable via Undo existant.
  - Tests : l'étoile de la bibliothèque (échoue aujourd'hui) doit générer une pièce ; géométrie étanche, dimensions conformes, erreurs réelles (forme vide, fichier corrompu) toujours signalées.
- Compatibilité arrière : identifiants internes invisibles inchangés (format de sauvegarde, préfixe de fichiers, chemin de déploiement) ; métadonnées visuelles mises au nouveau nom.
- Tooling : pnpm obligatoire (npm install échoue). Suite : 1 249 tests, tous verts après rebranding.

## Open questions & assumptions

- Phase 1 (adaptation auto) : en attente de validation utilisateur du plan avant implémentation ; phase 2 (parcours éclair) viendra après.
- Palette validée ? La modernisation menus/layout attendait confirmation — potentiellement fusionnée avec la phase 2.
- Aucune authentification ni stockage sécurisé impliqué dans ce projet (à confirmer).