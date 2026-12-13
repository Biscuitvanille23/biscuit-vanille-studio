# Project memory

## Product intent & audience

- **Biscuit Vanille Studio** : configurateur web d'emporte-pièces imprimables en 3D pour un public artisanal / pâtisserie.
- **Parcours cible** inspiré de Cutties (cutties.fr) : import d'image → emporte-pièce généré automatiquement → tampon optionnel → visualisation 3D → téléchargement STL. Aucune correction manuelle demandée au client ; le moteur **adapte automatiquement la géométrie** au lieu de refuser, tout en préservant le dessin original.
- Démarche itérative avec validation utilisateur avant chaque phase ; analyse/plan exigés avant tout code.

## Brand personality & voice

- Élégant, doux, professionnel, artisanal. Tagline : « L'atelier de vos emporte-pièces imprimables en 3D ».

## Visual design & UX direction

- Palette : crème/beige, brun doux, caramel (actions primaires), vieux rose poudré (accents, focus, boutons IA). Thèmes clair + sombre via variables CSS (noms inchangés).
- Typo : serif douce pour titres, sans lisible pour le corps, chargée via `index.html`.
- **UX cible (volet D)** : après import, aperçu 3D immédiat + panneau minimal (taille, tampon optionnel, bouton « Télécharger le STL ») ; réglages avancés actuels repliés dans une section « Réglages avancés » — rien n'est supprimé.
- **Import simplifié (volet A)** : détection automatique du traitement (dessin contrasté vs photo) ; dessin contrasté → génération 3D immédiate sans question ; photo → revue guidée existante conservée, présentée comme étape de confirmation. Le sélecteur de préréglage actuel se replie en « Options d'importation ».

## Decisions, constraints & rationale

- Contraintes permanentes : ne rien supprimer (outils, réglages, import/export, revue guidée), compatibilité STL préservée, ne pas modifier le moteur 3D interne ni l'export STL.
- **Plan global en 4 volets validé côté assistant, en attente de validation utilisateur avant implémentation** :
  - **A — Import auto** (voir UX ci-dessus).
  - **B — Adaptation auto des détails fins** : couche d'orchestration au-dessus du moteur ; détail le plus fin mesuré puis réessais — angle d'inclinaison par paliers (7→5→3→0°), puis épaisseur ; planchers imprimables (buse 0,4 mm type Bambu Lab P1S) : 0,4 mm dur, 0,8 mm qualité (prioritaire) ; max 6 tentatives ; dimensions client jamais modifiées (contrôle ±0,1 mm). Détail < 0,4 mm : erreur claire en français, aucun STL défectueux. Message discret des ajustements auto, annulable via Undo existant.
  - **C — Profil de coupe effilé (inspiration CookieCAD)** : base tranchante ~0,6–0,8 mm s'évasant vers le haut ; nouveau préréglage devenant **profil par défaut** des nouveaux projets ; profils existants (droits, renforcés) conservés ; projets existants gardent leurs réglages.
  - **D — Interface** (voir UX ci-dessus).
- Compatibilité arrière : identifiants internes invisibles inchangés (format de sauvegarde, préfixe de fichiers, chemin de déploiement) ; métadonnées visuelles mises au nouveau nom.
- Tooling : pnpm obligatoire (npm install échoue). Suite : 1 249 tests, tous verts après rebranding.
- Tests visés : l'étoile de la bibliothèque (échoue aujourd'hui) doit générer une pièce ; géométrie étanche, dimensions conformes ; vraies erreurs (forme vide, fichier corrompu, détail < 0,4 mm) toujours signalées ; revue guidée photo inchangée.

## Open questions & assumptions

- Plan global (volets A–D) : **non encore validé ni implémenté** — session précédente interrompue avant validation ; reprendre à la validation pour lancer l'implémentation.
- Palette validée ? La modernisation menus/layout attendait confirmation — potentiellement fusionnée avec le volet D.
- Aucune authentification ni stockage sécurisé impliqué dans ce projet (à confirmer).