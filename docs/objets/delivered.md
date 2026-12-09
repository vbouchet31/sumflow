# Nombres livrés (`delivered`)

> **État** : codé
> Issue 107. Le panneau ∑ (touche `N`) n'est plus là dès le début : il arrive par cette carte.

## 1. Idée et effet

- **En une phrase** : débloque le panneau « Nombres livrés » (bouton ∑ de la barre du haut, touche `N`), qui liste les nombres arrivés au Hub et leur débit.
- **Pourquoi il rend les parties différentes** : une carte d'information, prise contre un bâtiment ou une édition. Elle aide à repérer les vieilles lignes qui ne servent plus et les nombres utiles aux améliorations.
- **Exemples** :
  - sans la carte, on devine à l'œil quelle ligne livre encore l'ancienne cible ;
  - avec la carte, la ligne du 2 est grisée (inutile), celle du 3 est en jaune (cible du niveau) : on démolit la ligne du 2.

## 2. Carte

| Champ                     | Valeur                                                                 |
| ------------------------- | ---------------------------------------------------------------------- |
| Genre                     | `feature` tirable (`drawable: true`), effet `{ feature: 'delivered' }` |
| Filet de sécurité         | `pity: 3`                                                              |
| Carte unique (`maxPicks`) | oui (1)                                                                |
| Prérequis                 | aucun                                                                  |
| Niveau minimum            | 6                                                                      |
| Courbe de poids de départ | `flat(5)`                                                              |
| **Niveau repère**         | 12                                                                     |

## 3. Bâtiment (si l'objet en est un)

Sans objet : la carte débloque une interface.

## 4. Éditions

Sans objet.

## 5. Boutons du régleur et bornes

| Bouton                       | Valeur de départ | Borne basse | Borne haute |
| ---------------------------- | ---------------- | ----------- | ----------- |
| Facteur de poids de la carte | 1                | 0,2         | 3           |

## 6. Critères particuliers

- Critère 2 « n/a » : effet non modélisé (`UNMODELED`), le panneau ne change aucun coût.
- Critère 4 « n/a » : carte à `maxPicks`.

## 7. Historique des simulations

| Date       | Commande                            | Verdict (1 / 2 / 3)               | Valeurs               | Remarque                         |
| ---------- | ----------------------------------- | --------------------------------- | --------------------- | -------------------------------- |
| 2026-12-08 | `npm run sim -- --object delivered` | ✓ 100 % / n/a / ✓ 100 %           | `weightScale` = 1     | 1re offre au niveau 10 (médiane) |
| 2026-12-08 | `npm run tune -- delivered`         | ✓ / n/a / ✓ (réglage et contrôle) | `weightScale` = 1 → 1 | rien à changer                   |
| 2026-12-09 | `npm run sim` (niveau minimum 6)    | ✓ 100 % / n/a / ✓ 100 %           | `weightScale` = 1     | 1re offre au niveau 6 (médiane)  |

## 8. Décisions

- 2026-12-08 : carte tirable avec filet (`pity: 3`) plutôt que fil rouge : un joueur la voit à coup sûr vers les niveaux 9 à 11, mais choisit quand la prendre.
- 2026-12-08 : **pas de migration** (choix de l'auteur, peu de joueurs) : une partie en cours perd le panneau ∑ jusqu'à ce que la carte soit proposée et choisie.
- 2026-12-08 : démo animée (même principe que celle du panneau Améliorations) : ∑ s'ouvre, la cible en jaune, l'ancienne ligne grisée, puis fermeture. Un point à la craie entoure ∑ tant que le panneau n'a jamais été ouvert.

- 2026-12-09 : **niveau minimum 8 → 6** (issues 114, 115, 116, validé par l'auteur), pour élargir le tas des deux premiers magasins. Au niveau 6, les lignes des cibles 1 à 5 sont déjà inutiles : le panneau sert à les repérer.

## 9. Retours de parties de test

- Partie proposée : `?debug=1`, puis dans la console `__chalkflow.setLevel(9)` et `__chalkflow.forceOffer(['delivered'])`. Vérifier la démo, la craie sur ∑, puis `N`.
