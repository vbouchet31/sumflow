# Opposé (`negate`)

> **État** : proposé
> Proposition de l'auteur (2026-12-12) : un bâtiment qui change le signe d'un nombre (12 → −12, −15 → 15). Envoyé dans un additionneur, l'opposé fait une soustraction (10 + −8 = 2), **plus vite** que le Soustracteur. Vérifié : aucune opération du registre ne change le signe (l'« Inverseur » existant retourne les chiffres en **gardant** le signe : −34 ⇆ −43). Le nom « Inverseur » étant pris, le bâtiment s'appelle **Opposé** (le terme mathématique : l'opposé de 12 est −12).

## 1. Idée et effet

- **En une phrase** : un opérateur à une entrée qui écrit −A (12 → −12, −15 → 15, 0 → 0).
- **Pourquoi il rend les parties différentes** : la soustraction passe sur la **piste de l'additionneur**, la plus tôt améliorée du jeu, au lieu de la piste −/÷, la plus lente après l'Exposant. Le joueur choisit entre un Soustracteur compact mais lent, et un couple Opposé + additionneur plus grand mais bien plus rapide.
- **Exemples** :
  - Niveau 18, cible 594 = 600 − 6. Vers ce niveau, la piste + est souvent à 1 op/s, la piste −/÷ encore à 0,2 op/s. Sans lui : 5 Soustracteurs pour livrer 1 item/s. Avec lui : 6 → Opposé → −6, puis 600 + −6 dans **un** additionneur.
  - Avec le Totaliseur (somme de N items) : un tapis qui mélange des 50 et des −7 donne des sommes « avec retenue » (50 + 50 − 7 = 93) sans aucune soustraction.
  - Sans effet : une cible qui se fabrique sans soustraction (la plupart des carrés, des produits simples).

## 2. Carte

| Champ                     | Valeur                                                                  |
| ------------------------- | ----------------------------------------------------------------------- |
| Genre                     | `unlock` tirable (débloque pour de bon, comme l'Inverseur et le Carré)  |
| Filet de sécurité         | aucun                                                                   |
| Exemplaires par carte     | sans objet : posé sans limite une fois débloqué                         |
| Carte unique (`maxPicks`) | oui (1)                                                                 |
| Prérequis                 | − débloquée (`requires: [{ building: 'subtractor' }]`, fil rouge niv. 14) |
| Niveau minimum            | 15                                                                      |
| Courbe de poids de départ | `flat(5)` (comme l'Inverseur et le Carré)                               |
| **Niveau repère**         | 20 (`BENCHMARK_LEVELS`)                                                 |

## 3. Bâtiment

| Champ                | Valeur                                                                                                                                                                                             |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opération            | `negate` (registre, `inputs: ['A']`) : `neg(a) = clamp(−a)` dans `core/intmath.ts`. 0 → 0. −INT_MIN sature à INT_MAX (seul cas de saturation). Une sortie `O`, non commutatif. Opposé deux fois = A. |
| Empreinte et ports   | 1×2 pivotable, la même colonne que l'Inverseur : A en haut (faces N, O, E), O en bas (faces O, S, E). Pas de port B.                                                                                |
| Piste d'amélioration | **additionneur** : c'est ce qui le rend plus rapide que le Soustracteur (piste −/÷)                                                                                                               |
| Vitesse de base      | celle de la piste (× 1) : le couple Opposé + additionneur va au rythme de l'additionneur                                                                                                           |
| Dessin               | craie lie-de-vin (`#7a3a46`, cousine sombre du −), symbole `−x` ; pas de touche (toutes les lettres stables en QWERTY et AZERTY sont prises)                                                      |

## 4. Éditions

| Édition    | Effet                         |
| ---------- | ----------------------------- |
| Brillante  | effet commun : vitesse × 1,25 |
| Légendaire | effet commun : vitesse × 1,5  |

Comme tout opérateur ordinaire : une carte Édition s'applique sur un Opposé posé.

## 5. Boutons du régleur et bornes

| Bouton                       | Valeur de départ | Borne basse | Borne haute |
| ---------------------------- | ---------------- | ----------- | ----------- |
| Facteur de poids de la carte | 1                | 0,2         | 3           |

Pas de bouton de vitesse : comme les autres opérateurs ordinaires, il suit sa piste.

## 6. Critères particuliers

Aucun (les 4 critères standard, niveau repère 20). Le critère 1 (pas indispensable) est à lire de près : il dit si le Soustracteur reste utile.

## 7. Historique des simulations

| Date | Commande | Verdict (1 / 2 / 3 / 4) | Valeurs | Remarque |
| ---- | -------- | ----------------------- | ------- | -------- |

## 8. Décisions

- 2026-12-12, **nom « Opposé », id `negate`** (agent) : « Inverseur » désigne déjà le retournement des chiffres (`reverse`).
- 2026-12-12, **déblocage permanent plutôt que bâtiment spécial** (agent) : chaque ligne de soustraction rapide demande son Opposé ; en nombre limité, il ne servirait que sur une ou deux lignes et la carte dormirait (même constat que l'Inverseur, critère 2 à 6 %).
- 2026-12-12, **arrivée après le Soustracteur (niveau 15, prérequis −)** (agent) : avant, il remplacerait la récompense du fil rouge du niveau 14. Après, il en est l'amélioration.
- 2026-12-12, **modèle de coût** (agent) : le modèle ne connaît que les nombres de 1 à N, donc pas de −A. L'Opposé y est vu comme une soustraction moins chère : quand il est débloqué, le prix de `sub` devient `min(prix de −, prix de + + prix de l'Opposé)` (`pricedOperations`, `src/simtools/tools.ts`). Son critère 2 est donc mesuré, pas « n/a ».

## 9. Retours de parties de test

-
