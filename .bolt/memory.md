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

- Contraintes permanentes : ne rien supprimer (outils, réglages, import/export, revue guidée), compatibilité STL préservée, ne pas modifier le moteur 3D interne ni l'export STL. Interdictions client : pas de contournement d'erreurs, pas de remplacement des silhouettes complexes par des formes simples.
- **Plan en 4 volets (A–D) : validé, implémenté, vérifié** (tests, types, build OK).
  - **A — Import auto** : détection dessin contrasté vs photo dans `handleFileUpload` ; préréglage « Automatique » par défaut, manuel replié. Échec d'analyse → repli « Dessin contrasté ». Revectorisation soumise à la même détection.
  - **B — Adaptation auto** : recette enveloppante au-dessus de la recette cutter (moteur intact) ; réessais max 6 : inclinaison 7→5→3→0° puis épaisseur (0,8 puis 0,4 mm). Dimensions client jamais modifiées ; message d'ajustement annulable.
  - **C — Profil effilé par défaut** : paroi tranchante 0,8 mm, évasement 10° ; profils Fin/Standard/Robuste conservés, déduits des valeurs (aucun ID stocké) → projets existants inchangés.
- Performance : classifieur et adaptation chargés dynamiquement (budget bundle 200 Ko ; build à 197 Ko). Wrapper sans import statique de la recette cutter.
- Tooling : pnpm obligatoire (npm échoue). ~1 260 tests verts. Échecs variables sous forte parallélisation (préexistant) — chaque fichier passe isolé.
- Mode de travail client exigé : analyser et **présenter causes + corrections avant toute modification du code**. Tests automatisés doivent reproduire les cas réels avec les fichiers images et vérifier le résultat géométrique final.
- **Bug « boule de Noël » (analyse approfondie, en attente d'OK client)** : après corrections initiales, échec à « The wall thickness could not be measured ». Cause établie par reproduction : la descente d'angle/épaisseur atteint des paliers où les offsets produisent des boucles dégénérées (pointes MITER, liste de trous vide) ; la mesure (`distanceToContours`) lève une erreur `INVALID_GEOMETRY` (champ wallThickness) **non reconnue comme adaptable** par `isAdaptableFailure` → arrêt immédiat avec message technique. Correction proposée : traiter cette erreur comme adaptable (continuer la descente) et, à épuisement des paliers, la traduire en message clair en français (« détails… moins de 0,4 mm »). Garde du moteur conservée, aucun contournement.
- **Bug silhouette chien / jack.png (analyse approfondie, en attente d'OK client + fichier jack.png)** : vérifications faites — le SVG transmis au moteur est bien le SVG filtré (le champ `source` traverse la validation), et la sélection de sujet fonctionne sur reproduction synthétique (fond détecté et retiré). Divergence restante probable : le chien touche les bords de l'image → fond fragmenté en plusieurs bandes, aucun feuillet englobant dominant → la règle refuse prudemment de retirer et le rectangle persiste. Correction proposée : regrouper et retirer ensemble les contours touchant les bords si leur union couvre la majorité de l'image et que le sujet n'en fait pas partie ; ne rien retirer en cas de doute. Besoin du fichier jack.png (déposé dans le projet) pour trancher.
- Deux fichiers de diagnostic temporaires reproduisent les deux parcours réels (traceur → recette → moteur) ; à formaliser en tests définitifs lors des corrections (descente complète sur boule tracée, chien sans rectangle, détails intérieurs conservés, multi-formes intactes, étanchéité et dimensions STL). Build de production toujours vert après l'ajout des diagnostics.

## Open questions & assumptions

- Attente de validation client pour les deux corrections (erreur de mesure d'épaisseur adaptable + message clair ; détection des fonds fragmentés) et réception de jack.png pour reproduire exactement le cas du chien.
- Hypothèse non confirmée : le chien de jack.png touche les bords de l'image (scénario le plus probable du rectangle persistant).
- La modernisation menus/layout est possiblement couverte par le volet D — à confirmer si d'autres retouches visuelles sont attendues.
- Aucune authentification ni stockage sécurisé impliqué dans ce projet (à confirmer).