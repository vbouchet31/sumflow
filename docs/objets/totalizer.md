# Totaliseur (`totalizer`)

> **État** : réglé (le régleur garde les valeurs de départ ; partie de test à faire)
> Reprise de la PR 47 (« Proposition 16 : Totaliseur »), écrite avant les cartes et les paliers. Aucun bâtiment existant n'additionne plusieurs nombres d'une même entrée : le plus proche, le Réducteur `Σ` ([`reducer.md`](reducer.md)), additionne les **chiffres d'un seul** nombre. L'auteur a laissé à l'agent le choix du déblocage et de l'intégration aux offres (2026-12-01).

## 1. Idée et effet

- **En une phrase** : un bâtiment à une seule entrée qui additionne **N nombres à la suite** (N réglable de 2 à 9), puis sort le total.
- **Pourquoi il rend les parties différentes** : c'est une multiplication par une constante **depuis une seule ligne**. Plus besoin d'une deuxième ligne pour le facteur, et N peut aller jusqu'à 9 même quand l'extraction s'arrête à 5 ou 6. En échange, il consomme N nombres bruts pour un seul total : il économise de la place, pas de la matière.
- **Exemples** :
  - Cinq 2 donnent **10**, le seul nombre qui n'existe jamais sur la carte (sans lui : 5 × 2, deux lignes et un multiplicateur).
  - Trois 3 donnent 9 avant d'avoir débloqué l'extraction de 9.
  - Niveau 10 (cible 47, extraction ≤ 6) : un Totaliseur N = 9 sur des 5 donne 45, puis + 2. Sans lui, il faut fabriquer 9 = 4 + 5 sur une ligne à part.

## 2. Carte

| Champ                     | Valeur                                                                              |
| ------------------------- | ----------------------------------------------------------------------------------- |
| Genre                     | `special` (bâtiment en exemplaires comptés, avec son édition d'origine)             |
| Filet de sécurité         | aucun (vu dans 93 % des parties avant le repère sans filet)                         |
| Exemplaires par carte     | **2**                                                                               |
| Carte unique (`maxPicks`) | non : 2 prises au plus, donc **4 Totaliseurs** au maximum                           |
| Prérequis                 | × débloquée (`requires: [{ building: 'multiplier' }]`)                              |
| Niveau minimum            | **9**                                                                               |
| Courbe de poids de départ | `[(9, 3), (12, 5), (24, 5), (36, 3)]` (celle du Concaténateur, décalée d'un niveau) |
| **Niveau repère**         | 16 (`BENCHMARK_LEVELS`)                                                             |

## 3. Bâtiment

| Champ                | Valeur                                                                                                                                                                                                                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opération            | `total` (registre, `inputs: ['A']`, `folds: true`) : chaque cycle ajoute A à la somme (`add`, saturée à `INT_MIN` / `INT_MAX`) ; au N-ième nombre, la somme sort sur `O` et repart de 0. Les négatifs comptent (7, −2, 4 → 9). Le bâtiment garde N (`totalSize`), la somme et le compte. |
| Empreinte et ports   | 1×2 pivotable, la colonne de l'Inverseur : A en haut (faces N, O, E), le total en bas (faces O, S, E).                                                                                                                                                                                   |
| Piste d'amélioration | **tapis** : un nombre absorbé par « pas » de tapis, il n'est jamais le goulot de sa ligne. Sortie = vitesse du tapis ÷ N.                                                                                                                                                                |
| Vitesse de base      | × 1 (bouton `speed` du régleur)                                                                                                                                                                                                                                                          |
| Réglage de N         | clic sur le Totaliseur, puis **− et +** dans sa bulle de sélection (« − N = 5 + », de 2 à 9, boutons grisés aux bornes), annulable. Un nouveau Totaliseur prend le dernier N choisi (3 au départ). N est copié, collé et sauvegardé.                                                     |
| Dessin               | craie vert mousse (`#6f8f3a`, cousin de l'additionneur), symbole ⊞, ornement des bâtiments spéciaux ; pastille `n/N` sur la case de sortie. Touche **Y**.                                                                                                                                |

## 4. Éditions

| Édition    | Effet                         |
| ---------- | ----------------------------- |
| Brillante  | effet commun : vitesse × 1,25 |
| Légendaire | effet commun : vitesse × 1,5  |

## 5. Boutons du régleur et bornes

| Bouton                       | Valeur de départ | Borne basse | Borne haute |
| ---------------------------- | ---------------- | ----------- | ----------- |
| Facteur de poids de la carte | 1                | 0,2         | 3           |
| Facteur de vitesse           | 1                | 0,3         | 1,5         |

## 6. Critères particuliers

Aucun seuil adapté. **Critère 2 n/a** : le Totaliseur est listé dans `UNMODELED`. Un indice de décomposition ne propose qu'un seul A par opération, alors que n = N × v demande N items de v ; le lui faire proposer sous-estimerait son coût d'un facteur N. Son vrai gain (une ligne d'entrée au lieu de deux) tient au plan de l'usine, que le modèle ne simule pas. `OPERATION_HINTS.total` est donc vide.

## 7. Historique des simulations

| Date       | Commande                            | Verdict (1 / 2 / 3 / 4)               | Valeurs                                    | Remarque                                                                                                                 |
| ---------- | ----------------------------------- | ------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| 2026-12-01 | `npm run sim -- --object totalizer` | ✓ 100 % / n/a / ✓ 93 % / n/a          | `weightScale` = 1, `speed` = 1, repère 16  | 1re offre au niveau 11 en médiane                                                                                        |
| 2026-12-01 | `npm run sim` (tout le catalogue)   | 15 objets sur 15 OK                   | inchangées                                 | Concaténateur (même genre) toujours visible : 92 % au repère                                                             |
| 2026-12-01 | `npm run tune -- totalizer`         | contrôle ✓ 100 % / n/a / ✓ 93 % / n/a | `weightScale` = 1, `speed` = 1 (inchangés) | rien à appliquer ; 15 objets OK au contrôle. Le modèle ne voit pas le Totaliseur (indice 1,00) : `speed` n'y change rien |

## 8. Décisions

- 2026-12-01, **bâtiment spécial plutôt que déblocage permanent** (choix de l'agent) : posé sans limite, un « × N depuis une ligne » remplacerait le multiplicateur partout. En 2 exemplaires par carte, chaque Totaliseur est une pièce de puzzle qu'on place avec soin. Le genre `special` ne compte que le Concaténateur, alors que le genre `unlock` en compte déjà cinq : la règle « un genre par offre » le fait mieux ressortir.
- 2026-12-01, **après la ×, niveau 9** : avant la ×, ce serait la multiplication elle-même. Entre les niveaux 9 et 16, l'extraction plafonne à 5 ou 6 alors que les cibles montent de 47 à 466 : c'est là qu'un N jusqu'à 9 aide le plus.
- 2026-12-01, **vitesse du tapis** (piste `belt`) plutôt que celle de l'additionneur : à 0,25 op/s, un total de 5 nombres sortirait toutes les 20 s et l'objet serait inutile. Son coût est déjà payé en matière (N nombres pour un total).
- 2026-12-01, **symbole ⊞** plutôt que ∑ (PR 47) : ∑ se confond avec le Σ du Réducteur.
- 2026-12-01, **− et + plutôt qu'un bouton qui fait défiler N** (retour de l'auteur) : un bouton « N = 5 » ne se lisait pas comme un réglage.
- 2026-12-01, **non modélisé** (`UNMODELED`) : voir §6.

## 9. Retours de parties de test

-

Captures : [`totalizer/01-offre-recto.jpg`](totalizer/01-offre-recto.jpg), [`totalizer/02-offre-verso.jpg`](totalizer/02-offre-verso.jpg) (la carte dans une offre de palier, niveau 12), [`totalizer/03-scene.jpg`](totalizer/03-scene.jpg) (cinq 2 → 10 et trois 3 → 9 jusqu'au Hub), [`totalizer/04-bulle.jpg`](totalizer/04-bulle.jpg) (bulle « − N = 5 + »), [`totalizer/06-regler-N.jpg`](totalizer/06-regler-N.jpg) (régler N en 3 étapes), [`totalizer/05-infobulle.jpg`](totalizer/05-infobulle.jpg).
