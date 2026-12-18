# Inverseur (`reverse`)

> **État** : codé (réglage : le régleur garde les valeurs de départ ; partie de test à faire)
> Proposition de l'auteur (PR 15, « Atelier des chiffres ») : un opérateur à une seule entrée qui retourne l'ordre des chiffres. Le Réducteur Σ de la même PR n'est pas repris ici. L'auteur a laissé à l'agent le choix du déblocage et de la quantité (2026-11-30).

## 1. Idée et effet

- **En une phrase** : un opérateur à une entrée qui écrit les chiffres de A à l'envers (27 ⇆ 72, 120 ⇆ 21, −34 ⇆ −43).
- **Pourquoi il rend les parties différentes** : une cible peut se fabriquer « à l'envers ». Au lieu de chercher une recette pour la cible, on en cherche une pour son miroir, parfois bien plus simple.
- **Exemples** :
  - 72 : 8 × 9 demande deux extracteurs (8 et 9) ; avec l'Inverseur, 3 ^ 3 = 27 puis ⇆ donne 72 depuis un seul extracteur de 3 (capture ci-dessous).
  - Niveau 18 (cible 594 en moyenne) : 495 = 5 × 99 = 5 × 9 × 11, puis ⇆ donne 594.
  - Sans effet : une cible qui finit par 0 (aucun nombre retourné ne finit par 0) ou un palindrome (727).

## 2. Carte

| Champ                     | Valeur                                                                   |
| ------------------------- | ------------------------------------------------------------------------ |
| Genre                     | `unlock` tirable (débloque pour de bon, comme le Trieur et le satellite) |
| Filet de sécurité         | aucun                                                                    |
| Exemplaires par carte     | sans objet : posé sans limite une fois débloqué                          |
| Carte unique (`maxPicks`) | oui (1)                                                                  |
| Prérequis                 | × débloquée (`requires: [{ building: 'multiplier' }]`)                   |
| Niveau minimum            | 9                                                                        |
| Courbe de poids de départ | `flat(5)` (comme le satellite ; Trieur 6, Concaténateur 2 → 5 → 3)       |
| **Niveau repère**         | 15 (défaut)                                                              |

## 3. Bâtiment

| Champ                | Valeur                                                                                                                                                                                                                                                                                        |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opération            | `reverse` (registre, `inputs: ['A']`, première opération unaire) : chiffres de \|A\| à l'envers, signe de A gardé. Les zéros qui deviennent de tête disparaissent (120 → 21, 100 → 1) ; 0 → 0 ; \|INT_MIN\| compte comme INT_MAX ; résultat saturé (1 999 999 999 → INT_MAX). Une sortie `O`. |
| Empreinte et ports   | 1×2 pivotable : A en haut (faces N, O, E), O en bas (faces O, S, E). Pas de port B, donc pas de tampon B.                                                                                                                                                                                     |
| Piste d'amélioration | additionneur (opération simple, comme la PR 15)                                                                                                                                                                                                                                               |
| Vitesse de base      | celle de la piste (× 1)                                                                                                                                                                                                                                                                       |
| Dessin               | craie prune (`#94588a`), symbole ⇆ ; touche I                                                                                                                                                                                                                                                 |

## 4. Éditions

| Édition    | Effet                         |
| ---------- | ----------------------------- |
| Brillante  | effet commun : vitesse × 1,25 |
| Légendaire | effet commun : vitesse × 1,5  |

Comme tout opérateur ordinaire : une carte Édition s'applique sur un Inverseur posé.

## 5. Boutons du régleur et bornes

| Bouton                       | Valeur de départ | Borne basse | Borne haute |
| ---------------------------- | ---------------- | ----------- | ----------- |
| Facteur de poids de la carte | 1                | 0,2         | 3           |

Pas de bouton de vitesse : comme les autres opérateurs ordinaires, il suit sa piste.

## 6. Critères particuliers

Aucun (les 4 critères standard, niveau repère 15).

## 7. Historique des simulations

| Date       | Commande                                         | Verdict (1 / 2 / 3 / 4)                  | Valeurs                                                  | Remarque                                                                                                                                                                                |
| ---------- | ------------------------------------------------ | ---------------------------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-11-30 | `npm run sim -- --object reverse` (bât. spécial) | ✓ 100 % / ✗ 6 % / ✓ 97 % / n/a           | spécial, 1 exemplaire par carte, `maxPicks` 3, `speed` 1 | première version, abandonnée : il n'aide que sur 6 % des niveaux après sa prise. Sonde sur 1 040 cibles (niveaux 9 à 60) : 6 % améliorées, de 8 % (1 exemplaire) à 20 % (3 exemplaires) |
| 2026-11-30 | `npm run sim -- --object reverse` (déblocage)    | ✓ 100 % / ✓ 41 % / ✓ 97 % / n/a          | `weightScale` = 1                                        | même sonde : 41 % des cibles améliorées, d'environ 1 % (il sert surtout en cours de recette). 1re offre au niveau 10 en médiane                                                         |
| 2026-11-30 | `npm run sim` (tout le catalogue)                | 12 objets sur 12 OK                      | inchangées                                               | aucune régression                                                                                                                                                                       |
| 2026-11-30 | `npm run tune -- reverse`                        | contrôle ✓ 100 % / ✓ 41 % / ✓ 90 % / n/a | `weightScale` = 1 (inchangé)                             | les valeurs de départ respectent déjà les critères : rien à appliquer                                                                                                                   |

## 8. Décisions

- 2026-11-30, **déblocage permanent plutôt que bâtiment spécial** (choix de l'agent, délégué par l'auteur). En quantité limitée, l'Inverseur est une ligne à part qui ne sert qu'en dernière étape : il ne paie que sur les rares cibles dont le miroir est bien moins cher (6 % des cibles), et la carte dort le reste du temps (critère 2 ✗). Débloqué pour de bon, il se glisse aussi au milieu des recettes, sur 41 % des cibles, avec un gain faible (critère 2 ✓ ; critère 1 très loin : indice médien 0,97 au plus bas, p10 0,83). Le gain reste petit, donc pas besoin de limiter le nombre de bâtiments.
- 2026-11-30, **arrivée** : × débloquée (le miroir d'une cible sert surtout quand il se factorise), niveau 9, juste après le Concaténateur et le Trieur (niveau 8), pour étaler les arrivées, poids `flat(5)`, sans filet de sécurité (vu dans 97 % des parties avant le niveau 15).
- 2026-11-30, **opérations unaires dans le registre** : `OperationDef.inputs` vaut `['A', 'B']` ou `['A']` (`isUnary`). Un opérateur unaire n'a ni port ni tampon B, démarre son cycle dès qu'il a un A et ignore `b` dans `compute`. L'infobulle n'affiche pas la ligne B.
- 2026-11-30, **modèle de coût** : un indice unaire émet `(a, 0)` ; la recherche ne compte alors qu'un opérande. L'Inverseur propose le miroir de n s'il est plus petit (`down`), ou plus grand dans la borne du dernier pas (`up`, n + plus grande valeur). Le miroir d'une cible bien plus grande qu'elle (19 → 91) n'est donc pas vu : le modèle sous-estime un peu l'objet. Monotonie vérifiée par un test (ajouter l'Inverseur ne coûte jamais plus).
- 2026-11-30, **touche I** (comme Inverseur) : tous les chiffres sont pris, la barre affiche « I ».

## 9. Retours de parties de test

-

Image de référence : [`reverse/scene-infobulle.jpg`](reverse/scene-infobulle.jpg) (3 ^ 3 = 27, puis ⇆ donne 72 ; infobulle sans ligne B). La capture de la carte dans une offre de palier a été retirée du dépôt (issue 143).
