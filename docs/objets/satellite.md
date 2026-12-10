# Hub satellite (`satellite`)

> **État** : codé (réglage : le régleur garde les valeurs de départ ; partie de test à faire)
> Proposition de l'auteur (2026-11-29) : un petit hub (2×2) qui reprend l'objectif du hub principal, pour éviter les tapis très longs ; utile seulement quand l'usine s'étend ; nombre illimité une fois débloqué ; affiche l'objectif et la progression.

## 1. Idée et effet

- **En une phrase** : un bâtiment 2×2 qui reçoit des items comme le Hub : chaque item livré compte exactement comme s'il arrivait au Hub principal (objectif du niveau, paliers, améliorations).
- **Pourquoi il rend les parties différentes** : un module de fabrication lointain (près d'un gisement éloigné) livre sur place, au lieu de tirer un tapis jusqu'au centre. L'usine peut s'étaler en îlots.
- **Exemples** :
  - Niveau 18, le module qui fabrique la cible est posé près d'un gisement à 45 cases du Hub. Sans satellite : un tapis d'environ 45 cases, qui doit contourner les autres modules. Avec : un satellite au bout du module, 2 cases de tapis.
  - Deux modules à l'opposé l'un de l'autre fabriquent la même cible : chacun a son satellite, leurs livraisons s'additionnent sur la même barre de progression.
  - Une amélioration demande des 6 : un satellite posé à la sortie d'un extracteur de 6 lointain fait avancer l'amélioration sans tapis.

## 2. Carte

| Champ                     | Valeur                                                                      |
| ------------------------- | --------------------------------------------------------------------------- |
| Genre                     | `unlock` tirable (`drawable: true`), comme le Trieur : débloque pour de bon |
| Filet de sécurité         | `pity: 4`                                                                   |
| Exemplaires par carte     | sans objet : bâtiment ordinaire, posé sans limite une fois débloqué         |
| Carte unique (`maxPicks`) | oui (1)                                                                     |
| Prérequis                 | × débloquée (les cibles demandent alors des modules plus étendus)           |
| Niveau minimum            | 12                                                                          |
| Courbe de poids de départ | `flat(5)`                                                                   |
| **Niveau repère**         | 18                                                                          |

## 3. Bâtiment

| Champ                | Valeur                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Règle                | Comme le Hub : prend tout item instantanément, de n'importe quelle valeur, et appelle `deliver` (objectif du niveau, paliers, pistes d'amélioration, compteurs). Un item qui ne sert à rien est perdu, comme au Hub. Pas d'opération du registre, pas de calcul.                                                                                                           |
| Fin de partie        | Jeu libre : le satellite affiche « ✓ » et continue d'absorber.                                                                                                                                                                                                                                                                                                             |
| Empreinte et ports   | 2×2, non pivotable, 4 cases `any` en entrée sur toutes les faces extérieures (8 faces), comme un Hub en petit.                                                                                                                                                                                                                                                             |
| Manipulation         | Se pose, se démolit, se déplace, se copie et se colle comme un bâtiment ordinaire (contrairement au Hub principal). Pas d'édition.                                                                                                                                                                                                                                         |
| Clic                 | Un clic sans outil sur un satellite rouvre l'offre en attente, comme sur le Hub.                                                                                                                                                                                                                                                                                           |
| Piste d'amélioration | aucune (absorption instantanée)                                                                                                                                                                                                                                                                                                                                            |
| Vitesse              | illimitée, comme le Hub                                                                                                                                                                                                                                                                                                                                                    |
| Dessin               | règle du Hub (« ce que le jeu donne est réglé ») : cadre tracé à la règle en craie, comme le Hub (DECISIONS, « Hub et satellites tracés à la règle »), en plus petit ; cible en grand, « livré / demandé » et barre hachurée. Sous le seuil de détail (`LOD.buildingText`), le cadre seul. Icône d'outil : petit cadre tracé à la règle avec une barre hachurée. Touche J. |

## 4. Éditions

Aucune : comme le Hub, le satellite n'a pas d'effet d'édition (vitesse illimitée).

## 5. Boutons du régleur et bornes

| Bouton                        | Valeur de départ | Borne basse | Borne haute |
| ----------------------------- | ---------------- | ----------- | ----------- |
| Facteur de poids, `satellite` | 1                | 0,2         | 3           |

Pas de bouton de vitesse : le satellite ne calcule rien.

## 6. Critères particuliers

- Va dans `UNMODELED` : le modèle de coût ne simule pas les tapis ni les distances, donc un satellite ne change aucun coût. Critère 2 « n/a », critère 1 à 1 (sans effet mesurable).
- Les critères 3 (visible avant le niveau 18) et 4 (pas envahissant) s'appliquent normalement.

## 7. Historique des simulations

| Date       | Commande                            | Verdict (1 / 2 / 3 / 4)                  | Valeurs             | Remarque                                                                   |
| ---------- | ----------------------------------- | ---------------------------------------- | ------------------- | -------------------------------------------------------------------------- |
| 2026-11-29 | `npm run sim -- --object satellite` | ✓ 100 % / n/a / ✓ 100 % / n/a            | `weightScale` 1     | première offre au niveau 12 ; aucune régression du catalogue (9 objets OK) |
| 2026-11-29 | `npm run tune -- satellite`         | ✓ 100 % / n/a / ✓ 100 % / n/a (contrôle) | `weightScale` 1 → 1 | rien à changer ; critère 4 n/a (carte unique)                              |

## 8. Décisions

- Carte de déblocage tirable plutôt que déblocage d'office à un niveau fixe : le fil rouge reste inchangé, et le `pity` garantit qu'on la voit.
- Compte pour tout ce que compte le Hub (niveau, paliers, améliorations) : « même objectif » au sens strict, une seule fonction `deliver`.

## 9. Retours de parties de test

- Partie de test proposée : `?debug=1`, puis dans la console `__chalkflow.setLevel(12)` et `__chalkflow.forceOffer(['satellite'])` (ou `__chalkflow.grant('satellite')`), touche J pour poser des satellites près d'un module éloigné.
