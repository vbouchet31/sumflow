# Brûleur (`burner`)

> **État** : proposé
> Proposition de l'auteur (2026-12-01) : un objet « brûleur » qui détruit simplement les nombres qui y entrent. Avec le diviseur (quotient, reste), certains nombres ne servent à rien et encombrent les tapis. Pas de limite de nombre. Trois propositions graphiques : `docs/objets/burner-visuels.html`.

## 1. Idée et effet

- **En une phrase** : une case 1×1, entrées sur ses 4 faces, qui accepte tout nombre, tout de suite, et le fait disparaître (rien n'est compté nulle part).
- **Pourquoi il rend les parties différentes** : une sortie inutile ne bloque plus un bâtiment et ne coûte plus un long tapis vers le Hub. On peut se servir du diviseur pour **un seul** de ses deux résultats, ou d'un Trieur pour un seul côté, à l'endroit même où on en a besoin.
- **Ce qui existe déjà** : le Hub et le Hub satellite (niveau 12, 2×2) acceptent déjà tout. Le Brûleur ne fait rien de nouveau : il le fait **plus petit** (1×1), **collé au port**, et **sans fausser les compteurs** (un nombre brûlé n'est pas « livré »).
- **Exemples** :
  - Niveau 18, cible 631 : 3 790 ÷ 6 donne Q = 631 et R = 4. Le diviseur ne démarre un cycle que si **ses deux sorties** ont de la place : sans débouché pour R, il s'arrête après 2 restes. Sans Brûleur : un tapis du port R jusqu'au Hub (souvent 15 à 30 cases) ou un satellite 2×2 à côté. Avec : un Brûleur collé sur le port R, une case.
  - Usage « modulo » : 4 000 ÷ 7 donne Q = 571 (inutile) et R = 3 (voulu). Le Brûleur avale les 571.
  - Trieur « = 631 » sur un tapis mélangé : la sortie ✗ va dans un Brûleur quand on ne veut pas reboucler.

## 2. Carte

| Champ                     | Valeur                                                                   |
| ------------------------- | ------------------------------------------------------------------------ |
| Genre                     | `unlock` tirable (débloque pour de bon, comme le Trieur et le satellite) |
| Filet de sécurité         | `pity: 4`                                                                |
| Exemplaires               | sans limite : posé autant de fois qu'on veut une fois débloqué           |
| Carte unique (`maxPicks`) | 1                                                                        |
| Prérequis                 | ÷ débloqué (`{ building: 'divider' }`)                                   |
| Niveau minimum            | 18 (le ÷ est donné à la fin du niveau 17)                                |
| Courbe de poids de départ | `flat(5)`                                                                |
| **Niveau repère**         | 22                                                                       |

### Quand le proposer (analyse)

| Niveaux     | Source de nombres inutiles                      | Besoin d'un Brûleur                                                                                     |
| ----------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| 1 à 7       | aucune (une seule sortie par opérateur)         | nul                                                                                                     |
| 8 à 17      | sortie ✗ du Trieur (s'il est pris), tapis mêlés | faible : le ✗ se reboucle le plus souvent ; le Hub, puis le satellite (dès 12), absorbent le reste      |
| **18 et +** | **reste ou quotient du ÷**, à chaque diviseur   | **réel** : chaque ÷ utilisé pour un seul résultat demande un débouché, sinon il se bloque après 2 items |
| 20 et +     | chaînes de ÷, Réducteur, Trieur « multiple de » | croissant : plusieurs sorties à jeter par module                                                        |

- **Pas avant 18** : une offre ne montre que 2 cartes (3 ou 4 avec l'Éventail). Une carte faible proposée trop tôt prend la place d'un vrai choix, pour un problème que le joueur n'a pas encore.
- **Dès 18, avec un filet** : le besoin arrive d'un coup, avec le ÷. Le filet (`pity: 4`) le montre au plus tard après 4 offres (environ 1,5 niveau, 10 à 15 minutes) : le joueur le voit quand il commence à en avoir besoin.
- **Carte unique** : une fois pris, il sort du tas ; refusé, il revient (poids 5, comme le Trieur). Le critère 4 (pas envahissant) ne s'applique pas à une carte unique.

## 3. Bâtiment

| Champ                 | Valeur                                                                                                                                                                                                                             |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Règle                 | Pas d'opération du registre. `resolveTarget` renvoie une cible `burner` ; `offer` accepte **tout** nombre (négatifs, 0, `INT_MIN`, `INT_MAX`), tout de suite, sans tampon, sans limite de débit (comme le Hub). Rien n'est compté. |
| Ce qui n'est pas fait | pas de `deliver` : ni objectif, ni palier, ni amélioration, ni `totalDelivered`. Un compteur « brûlés » par bâtiment, non sauvegardé, pour l'infobulle seulement (à trancher au code).                                             |
| Empreinte et ports    | 1×1, non pivotable, entrées sur les 4 faces (`block(1)`, `anyRole: 'input'`), comme une pièce de départ de téléporteur. Se colle directement sur un port de sortie (lien direct, PLAN §6.4) ou au bout d'un tapis.                 |
| Piste d'amélioration  | aucune (absorption instantanée)                                                                                                                                                                                                    |
| Vitesse de base       | sans objet                                                                                                                                                                                                                         |
| Dessin                | à choisir parmi les 3 propositions de `burner-visuels.html` ; recommandé : **B, la flamme** (craie orange et jaune), item qui rétrécit, grise, puis petite fumée. Touche **V** (Q, Y et Z sont les autres lettres libres).         |

## 4. Éditions

| Édition    | Effet                                                                      |
| ---------- | -------------------------------------------------------------------------- |
| Brillante  | aucune : une carte Édition ne s'applique pas au Brûleur (rien à accélérer) |
| Légendaire | aucune                                                                     |

## 5. Boutons du régleur et bornes

| Bouton                     | Valeur de départ | Borne basse | Borne haute |
| -------------------------- | ---------------- | ----------- | ----------- |
| Facteur de poids, `burner` | 1                | 0,2         | 3           |

Pas de bouton de vitesse : rien à régler, le Brûleur absorbe tout.

## 6. Critères particuliers

- **`UNMODELED`** : le modèle de coût ne simule ni tapis, ni distances, ni blocage d'une sortie pleine. Critère 2 « n/a », critère 1 trivialement respecté (indice 1).
- Critère 4 : n/a (carte unique).
- Seul le critère 3 (visible) est jugé : offert avant le niveau 22 dans au moins 50 % des parties. Comme pour le Trieur, le simulateur dit **quand** on voit la carte, pas **si** elle sert : la partie de test tranche.

## 7. Historique des simulations

| Date | Commande | Verdict (1 / 2 / 3 / 4) | Valeurs | Remarque |
| ---- | -------- | ----------------------- | ------- | -------- |

## 8. Décisions

- 2026-12-01, **proposition** : bâtiment ordinaire débloqué par une carte tirable (`unlock`, `maxPicks: 1`), posé sans limite, hors registre des opérations, sans piste ni édition. Prérequis ÷, niveau 18, `flat(5)`, `pity: 4`, repère 22.
- 2026-12-01, **alternative écartée (à confirmer)** : le donner d'office avec le ÷ (fil rouge). Plus simple pour le joueur et ne prend pas de place dans une offre, mais l'auteur veut le voir dans les offres.

## 9. Retours de parties de test

-
