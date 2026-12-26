# Opposé (`negate`)

> **État** : réglé (critère 2 sorti en attendant un modèle plus réaliste, issue #121 ; partie de test à faire)
> Proposition de l'auteur (2026-12-12) : un bâtiment qui change le signe d'un nombre (12 → −12, −15 → 15). Envoyé dans un additionneur, l'opposé fait une soustraction (10 + −8 = 2), **plus vite** que le Soustracteur. Vérifié : aucune opération du registre ne change le signe (l'« Inverseur » existant retourne les chiffres en **gardant** le signe : −34 ⇆ −43). Le nom « Inverseur » étant pris, le bâtiment s'appelle **Opposé** (le terme mathématique : l'opposé de 12 est −12).

## 1. Idée et effet

- **En une phrase** : un opérateur à une entrée qui écrit −A (12 → −12, −15 → 15, 0 → 0).
- **Pourquoi il rend les parties différentes** : la soustraction passe sur la **piste de l'additionneur**, la plus tôt améliorée du jeu, au lieu de la piste −/÷, la plus lente après l'Exposant. Le joueur choisit entre un Soustracteur compact mais lent, et un couple Opposé + additionneur plus grand mais bien plus rapide.
- **Exemples** :
  - Niveau 18, cible 594 = 600 − 6. Vers ce niveau, la piste + est souvent à 1 op/s, la piste −/÷ encore à 0,2 op/s. Sans lui : 5 Soustracteurs pour livrer 1 item/s. Avec lui : 6 → Opposé → −6, puis 600 + −6 dans **un** additionneur.
  - Avec le Totaliseur (somme de N items) : un tapis qui mélange des 50 et des −7 donne des sommes « avec retenue » (50 + 50 − 7 = 93) sans aucune soustraction.
  - Sans effet : une cible qui se fabrique sans soustraction (la plupart des carrés, des produits simples).

## 2. Carte

| Champ                     | Valeur                                                                    |
| ------------------------- | ------------------------------------------------------------------------- |
| Genre                     | `unlock` tirable (débloque pour de bon, comme l'Inverseur et le Carré)    |
| Filet de sécurité         | aucun                                                                     |
| Exemplaires par carte     | sans objet : posé sans limite une fois débloqué                           |
| Carte unique (`maxPicks`) | oui (1)                                                                   |
| Prérequis                 | − débloquée (`requires: [{ building: 'subtractor' }]`, fil rouge niv. 14) |
| Niveau minimum            | 15                                                                        |
| Courbe de poids de départ | `flat(5)` (comme l'Inverseur et le Carré)                                 |
| **Niveau repère**         | 20 (`BENCHMARK_LEVELS`)                                                   |

## 3. Bâtiment

| Champ                | Valeur                                                                                                                                                                                               |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opération            | `negate` (registre, `inputs: ['A']`) : `neg(a) = clamp(−a)` dans `core/intmath.ts`. 0 → 0. −INT_MIN sature à INT_MAX (seul cas de saturation). Une sortie `O`, non commutatif. Opposé deux fois = A. |
| Empreinte et ports   | 1×2 pivotable, la même colonne que l'Inverseur : A en haut (faces N, O, E), O en bas (faces O, S, E). Pas de port B.                                                                                 |
| Piste d'amélioration | **additionneur** : c'est ce qui le rend plus rapide que le Soustracteur (piste −/÷)                                                                                                                  |
| Vitesse de base      | celle de la piste (× 1) : le couple Opposé + additionneur va au rythme de l'additionneur                                                                                                             |
| Dessin               | craie lie-de-vin (`#7a3a46`, cousine sombre du −), symbole `−x` ; pas de touche (toutes les lettres stables en QWERTY et AZERTY sont prises)                                                         |

## 4. Éditions

| Édition    | Effet                         |
| ---------- | ----------------------------- |
| Brillante  | effet commun : vitesse × 1,25 |
| Légendaire | effet commun : vitesse × 1,5  |

Comme tout opérateur ordinaire : une carte Édition s'applique sur un Opposé posé.

## 5. Boutons du régleur et bornes

| Bouton                       | Valeur de départ | Borne basse | Borne haute |
| ---------------------------- | ---------------- | ----------- | ----------- |
| Facteur de poids de la carte | 1 (réglé : 1,5)  | 0,2         | 3           |

Pas de bouton de vitesse : comme les autres opérateurs ordinaires, il suit sa piste.

## 6. Critères particuliers

Critère 2 (pas inutile) **sorti pour le moment** (`UNMODELED`, décision de l'auteur) : le modèle n'utilise presque jamais la soustraction, il ne peut donc pas juger une soustraction plus rapide. À reprendre avec l'issue #121 (un modèle de coût plus proche d'un joueur humain). Les critères 1 et 3 restent jugés (niveau repère 20) ; le critère 1 dit si le Soustracteur reste utile.

## 7. Historique des simulations

| Date       | Commande                                                        | Verdict (1 / 2 / 3 / 4)        | Valeurs                         | Remarque                                                                                                                                                                           |
| ---------- | --------------------------------------------------------------- | ------------------------------ | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-12 | `npm run sim -- --object negate`                                | ✓ 100 % / ✗ 4 % / ✓ 53 % / n/a | `weightScale` = 1               | 1re offre au niveau 19 en médiane. Indice médian 1,00 après la prise : le modèle n'utilise presque jamais la soustraction                                                          |
| 2026-12-12 | sonde (cibles ± 8 % des niveaux 15 à 40)                        |                                |                                 | la soustraction sert dans 0 à 1 % des recettes ; l'Opposé améliore 0 à 17 % des cibles, d'un gain moyen de 0,2 à 3 %                                                               |
| 2026-12-12 | `npm run tune -- negate`                                        | ✓ 100 % / ✗ 5 % / ✓ 58 % / n/a | meilleure : `weightScale` = 1,2 | aucune valeur dans les bornes : le poids ne change pas l'utilité. Rien d'appliqué                                                                                                  |
| 2026-12-12 | `npm run sim -- --object ephemeral-vein` (avec / sans l'Opposé) | critère 2 : ✗ 21 % / ✗ 23 %    | inchangées                      | le Filon échouait déjà sans l'Opposé : pas une régression (marge de bruit)                                                                                                         |
| 2026-12-12 | `npm run sim -- --object negate` (critère 2 sorti)              | ✓ 100 % / n/a / ✓ 53 % / n/a   | `weightScale` = 1               | OK                                                                                                                                                                                 |
| 2026-12-12 | `npm run tune -- negate` (critère 2 sorti)                      | ✓ 100 % / n/a / ✓ 58 % / n/a   | `weightScale` = 1 (inchangé)    | les valeurs de départ respectent déjà les critères : rien à appliquer                                                                                                              |
| 2026-12-12 | `npm run sim` (tout le catalogue, avec / sans l'Opposé)         | 20 sur 22 / 20 sur 21 OK       | inchangées                      | Réducteur visible 55 % → 45 % (une carte de plus au tirage dès le niveau 15) : dans la marge de bruit (12,9 points), à surveiller. Filon éphémère : critère 2 déjà ✗ sans l'Opposé |
| 2026-12-26 | `npm run tune -- negate --apply`                                | critère 3 : ✗ 40 % → ✓ 58 %    | `weightScale` 1 → 1,5           | après la carte Copier-coller, qui rend les autres un peu plus rares                                                                                                                |

## 8. Décisions

- 2026-12-12, **nom « Opposé », id `negate`** (agent) : « Inverseur » désigne déjà le retournement des chiffres (`reverse`).
- 2026-12-12, **déblocage permanent plutôt que bâtiment spécial** (agent) : chaque ligne de soustraction rapide demande son Opposé ; en nombre limité, il ne servirait que sur une ou deux lignes et la carte dormirait (même constat que l'Inverseur, critère 2 à 6 %).
- 2026-12-12, **arrivée après le Soustracteur (niveau 15, prérequis −)** (agent) : avant, il remplacerait la récompense du fil rouge du niveau 14. Après, il en est l'amélioration.
- 2026-12-12, **barre de construction** : avec l'Opposé, la barre complète en icônes demande environ 1 490 px (1 310 px sans les objets à exemplaires). Plus étroite, elle se replie en familles, comme prévu. Les tests e2e qui débloquent tout passent à 1 366 × 768.
- 2026-12-12, **modèle de coût** (agent) : le modèle ne connaît que les nombres de 1 à N, donc pas de −A. L'Opposé y est vu comme une soustraction moins chère : quand il est débloqué, le prix de `sub` devient `min(prix de −, prix de + + prix de l'Opposé)` (`pricedOperations`, `src/simtools/tools.ts`). Sonde : la soustraction ne sert que dans 0 à 1 % des recettes, l'Opposé n'y change presque rien (critère 2 à 4 %).
- 2026-12-12, **critère 2 sorti** (auteur) : le modèle n'est pas assez réaliste. Un humain n'optimise pas à fond et repart des lignes du niveau précédent (`18 × 22` devient `18 × (22 + 3) + 12`), ce qui rend la soustraction bien plus utile que dans le modèle. L'Opposé passe dans `UNMODELED` en attendant de revoir le modèle (issue #121).

## 9. Retours de parties de test

-

Image de référence : [`negate/scene-infobulle.jpg`](negate/scene-infobulle.jpg) (1 → Opposé → −1, puis 2 + −1 = 1 livré au hub ; infobulle sans ligne B). Les captures de la barre (complète en icônes à 1 536 px, repliée avec la famille Calcul ouverte à 1 280 px) ont été retirées du dépôt (issue 143).
