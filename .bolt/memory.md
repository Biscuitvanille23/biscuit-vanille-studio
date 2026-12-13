# Project memory

## Product intent & audience

- **Biscuit Vanille Studio** : configurateur web d'emporte-pièces imprimables en 3D pour un public artisanal / pâtisserie.
- **Parcours cible** inspiré de Cutties (cutties.fr) : import d'image → emporte-pièce généré automatiquement → tampon optionnel → visualisation 3D → téléchargement STL. Aucune correction manuelle demandée au client ; le moteur **adapte automatiquement la géométrie** au lieu de refuser, tout en préservant le dessin original.

## Brand personality & voice

- Élégant, doux, professionnel, artisanal. Tagline : « L'atelier de vos emporte-pièces imprimables en 3D ».

## Visual design & UX direction

- Palette : crème/beige, brun doux, caramel (actions primaires), vieux rose poudré (accents, focus, boutons IA). Thèmes clair + sombre via variables CSS (noms inchangés).
- Typo : serif douce pour titres, sans lisible pour le corps, chargée via `index.html`.
- Interface simplifiée (volet D) : « Télécharger le STL » + « Réglages » sous l'aperçu 3D ; « Réglages avancés » replié par défaut, sections clés ouvertes ; rien n'a été supprimé.

## Decisions, constraints & rationale

- Contraintes permanentes : ne rien supprimer (outils, réglages, import/export, revue guidée), compatibilité STL préservée, ne pas modifier le moteur 3D interne ni l'export STL. Interdictions client : pas de contournement d'erreurs, pas de remplacement des silhouettes complexes par des formes simples.
- **Plan en 4 volets (A–D) : validé, implémenté, vérifié.**
  - **A — Import auto** : détection dessin contrasté vs photo dans `handleFileUpload` ; préréglage « Automatique » par défaut, manuel replié. Échec d'analyse → repli « Dessin contrasté ». Revectorisation soumise à la même détection.
  - **B — Adaptation auto** : recette enveloppante au-dessus de la recette cutter (moteur intact) ; réessais max 6 : inclinaison 7→5→3→0° puis épaisseur (0,8 puis 0,4 mm). Dimensions client jamais modifiées ; message d'ajustement annulable.
  - **C — Profil effilé par défaut** : paroi tranchante 0,8 mm, évasement 10° ; profils Fin/Standard/Robuste déduits des valeurs (aucun ID stocké) → projets existants inchangés.
- **Bug « boule de Noël » : corrigé et validé par tests.** L'erreur de mesure d'épaisseur (`INVALID_GEOMETRY` / wallThickness, provoquée par offsets produisant des boucles dégénérées aux paliers fins) est traitée comme **adaptable** → descente poursuivie ; à épuisement des 6 paliers, message clair en français (« détails… moins de 0,4 mm »). Garde du moteur intacte, aucun STL invalide possible.
- **Exigence client : détection universelle des silhouettes** — quel que soit le fond (blanc, noir, clair, foncé, transparent) : identifier le sujet et son contour via contraste, luminosité et canal alpha ; jamais confondre fond et forme ; fonctionner pour sujets noirs et blancs, sans dépendre d'une couleur. Si la distinction n'est pas fiable → proposer une **préparation guidée** plutôt que générer une mauvaise forme (proposition à implémenter, non confirmée). L'heuristique actuelle est géométrique (indépendante de la couleur) ; couverte par `subjectSelection.universal.test.ts` (9 tests : 5 fonds, détails intérieurs, multi-formes, sujet touchant les bords).
- **Bug silhouette chien / jack.webp (en attente d'analyse)** : le SVG transmis au moteur est bien le SVG filtré ; sélection de sujet OK sur reproduction synthétique. Hypothèse : sujet touchant les bords → fond fragmenté en bandes, aucun feuillet englobant dominant → retrait prudent refusé, rectangle persistant. Correction proposée (non appliquée, **validation client + reproduction exigées avant toute modification**) : regrouper les contours de bordure et ne les retirer que si leur union couvre la majorité de l'image sans inclure le sujet ; ne rien retirer en cas de doute.
- **Diagnostics temporaires supprimés** et remplacés par des tests définitifs : `subjectSelection.universal.test.ts` + `subjectGeneration.fullpath.test.ts` (parcours complet traceur → recette → moteur → STL : chien sans rectangle, boule adaptée ou erreur française, étanchéité, STL valides). Parser retournant l'union : cast propre après validation par le parseur (type ancré au document cutter).
- Performance : classifieur et adaptation chargés dynamiquement (budget bundle 200 Ko). Wrapper sans import statique de la recette cutter.
- Tooling : pnpm obligatoire (npm échoue). **1 284 tests verts** ; types 0 erreur ; build de production OK. Échecs variables sous forte parallélisation (préexistant) — passer par fichiers isolés.
- Mode de travail client exigé : analyser et **présenter causes + corrections avant toute modification du code** ; tests automatisés reproduisant les cas réels avec les fichiers images et vérifiant le résultat géométrique final.

## Open questions & assumptions

- **jack.webp pas encore déposé dans le projet** : reproduction exacte du défaut chien bloquée ; aucune modification de l'heuristique des fonds fragmentés avant analyse du fichier réel.
- Préparation guidée en cas de sujet/fond non distinguables : exigence formulée, design et implémentation à définir.
- La modernisation menus/layout est possiblement couverte par le volet D — à confirmer si d'autres retouches visuelles sont attendues.
- Aucune authentification ni stockage sécurisé impliqué dans ce projet (à confirmer).