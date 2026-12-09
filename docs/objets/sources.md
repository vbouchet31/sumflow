# Origine des nombres (`sources`)

> **État** : codé
> Issue 107. Le navigateur des sources (clic sur un nombre du panneau ∑) arrive par cette carte, après Nombres livrés.

## 1. Idée et effet

- **En une phrase** : dans le panneau ∑, un clic sur un nombre emmène la vue au bâtiment qui le fabrique (entouré à la craie, avec une pastille « d'où vient ce nombre » et ses flèches de navigation).
- **Pourquoi il rend les parties différentes** : sur une grande usine, retrouver la ligne d'un vieux nombre devient instantané ; démolir ou réutiliser une ligne coûte moins de temps.
- **Exemples** :
  - le 2 est encore livré mais ne sert plus : un clic sur 2 montre son additionneur, au fond de l'usine ;
  - sans la carte, le nombre du panneau n'est plus un bouton.

## 2. Carte

| Champ                     | Valeur                                                               |
| ------------------------- | -------------------------------------------------------------------- |
| Genre                     | `feature` tirable (`drawable: true`), effet `{ feature: 'sources' }` |
| Filet de sécurité         | `pity: 5`                                                            |
| Carte unique (`maxPicks`) | oui (1)                                                              |
| Prérequis                 | `{ feature: 'delivered' }` (carte Nombres livrés prise)              |
| Niveau minimum            | 13                                                                   |
| Courbe de poids de départ | `flat(4)`                                                            |
| **Niveau repère**         | 18                                                                   |

## 3. Bâtiment (si l'objet en est un)

Sans objet : la carte débloque une interface.

## 4. Éditions

Sans objet.

## 5. Boutons du régleur et bornes

| Bouton                       | Valeur de départ | Borne basse | Borne haute |
| ---------------------------- | ---------------- | ----------- | ----------- |
| Facteur de poids de la carte | 1                | 0,2         | 3           |

## 6. Critères particuliers

- Critère 2 « n/a » : effet non modélisé (`UNMODELED`), le simulateur n'a pas d'usine.
- Critère 4 « n/a » : carte à `maxPicks`.

## 7. Historique des simulations

| Date       | Commande                          | Verdict (1 / 2 / 3)               | Valeurs               | Remarque                                                                                                  |
| ---------- | --------------------------------- | --------------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------- |
| 2026-12-08 | `npm run sim -- --object sources` | ✓ 100 % / n/a / ✗ 0 %             | `weightScale` = 1     | défaut du simulateur : `object:sources` ne prenait pas Nombres livrés, la carte n'était jamais disponible |
| 2026-12-08 | `npm run sim`                     | ✓ 100 % / n/a / ✓ 100 %           | `weightScale` = 1     | après correction (`cardPrerequisites` suit `{ feature }`) ; 1re offre au niveau 15 (médiane)              |
| 2026-12-08 | `npm run tune -- sources`         | ✓ / n/a / ✓ (réglage et contrôle) | `weightScale` = 1 → 1 | rien à changer                                                                                            |

## 8. Décisions

- 2026-12-08 : prérequis sur la fonction `delivered` (pas sur la carte) : sans panneau ∑, il n'y a rien sur quoi cliquer.
- 2026-12-08 : **pas de migration** (choix de l'auteur) : une partie en cours perd le navigateur jusqu'à la carte.
- 2026-12-08 : démo animée : ∑ s'ouvre, clic sur le 2 grisé, la vue glisse jusqu'à l'ancien additionneur entouré, puis la pastille se ferme.

## 9. Retours de parties de test

- Partie proposée : `?debug=1`, puis dans la console `__chalkflow.setLevel(14)`, `__chalkflow.grant('delivered')` et `__chalkflow.forceOffer(['sources'])`. Vérifier la démo, puis un clic sur un nombre du panneau ∑.
