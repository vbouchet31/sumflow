# Carré (`square`)

> **État** : codé (réglage : le régleur garde les valeurs de départ ; partie de test à faire)
> Proposition de l'auteur (2026-12-02) : un « au carré » n'a d'intérêt face à l'Exposant (qui fait déjà A ^ 2) que s'il est **plus rapide**. Il suit donc la **piste du Multiplicateur** (choix de l'auteur), bien plus tôt améliorée que celle de l'Exposant. Troisième opérateur à une seule entrée, après l'Inverseur ([`reverse.md`](reverse.md)) et le Réducteur ([`reducer.md`](reducer.md)).

## 1. Idée et effet

- **En une phrase** : un opérateur à une entrée qui écrit A × A (7 → 49, 18 → 324, −5 → 25).
- **Pourquoi il rend les parties différentes** : un carré coûte **un seul** item au lieu de deux (× demande A et B) et **aucune ligne de 2** (^ demande B = 2). Il arrive aussi avant l'Exposant (niveau 21) : les carrés deviennent une recette dès le milieu de partie.
- **Exemples** :
  - Niveau 15, base 324 = 18² (la cible tirée varie de ± 8 %). Sans lui : 18 × 18, deux items de 18 par item livré (deux lignes, ou une ligne coupée en deux). Avec lui : un seul item de 18, une seule ligne.
  - Après le niveau 21, une cible de 961 = 31². L'Exposant demande une ligne de 31 **et** une ligne de 2, sur la piste la plus lente (premier palier à 650, contre 45 pour ×). Le Carré prend la seule ligne de 31, à la vitesse du ×.
  - Sans effet : une cible qui n'est pas un carré parfait et dont aucune étape ne passe par un carré.

## 2. Carte

| Champ                     | Valeur                                                                     |
| ------------------------- | -------------------------------------------------------------------------- |
| Genre                     | `unlock` tirable (débloque pour de bon, comme l'Inverseur et le Réducteur) |
| Filet de sécurité         | aucun                                                                      |
| Exemplaires par carte     | sans objet : posé sans limite une fois débloqué                            |
| Carte unique (`maxPicks`) | oui (1)                                                                    |
| Prérequis                 | × débloquée (`requires: [{ building: 'multiplier' }]`)                     |
| Niveau minimum            | 12                                                                         |
| Courbe de poids de départ | `flat(5)` (comme l'Inverseur et le satellite ; Réducteur 4, Trieur 6)      |
| **Niveau repère**         | 18 (`BENCHMARK_LEVELS`)                                                    |

## 3. Bâtiment

| Champ                | Valeur                                                                                                                                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Opération            | `square` (registre, `inputs: ['A']`) : `mul(a, a)` de `core/intmath.ts`. Toujours positif ou nul ((−5)² = 25), 0 → 0, 1 → 1. \|A\| > 46 340 sature à INT_MAX (INT_MIN compris), comme ×. Une sortie `O`, non commutatif. |
| Empreinte et ports   | 1×2 pivotable, la même colonne que l'Inverseur : A en haut (faces N, O, E), O en bas (faces O, S, E). Pas de port B, donc pas de tampon B.                                                                               |
| Piste d'amélioration | **multiplicateur** (choix de l'auteur) : `x²` est un `x × x`, et cette piste est améliorée bien avant celle de l'Exposant                                                                                                |
| Vitesse de base      | celle de la piste (× 1)                                                                                                                                                                                                  |
| Dessin               | craie terre d'ombre (`#7a5236`, cousine sombre du ×), symbole `x²` ; pas de touche (toutes les lettres stables en QWERTY et AZERTY sont prises)                                                                          |

## 4. Éditions

| Édition    | Effet                         |
| ---------- | ----------------------------- |
| Brillante  | effet commun : vitesse × 1,25 |
| Légendaire | effet commun : vitesse × 1,5  |

Comme tout opérateur ordinaire : une carte Édition s'applique sur un Carré posé.

## 5. Boutons du régleur et bornes

| Bouton                       | Valeur de départ | Borne basse | Borne haute |
| ---------------------------- | ---------------- | ----------- | ----------- |
| Facteur de poids de la carte | 1                | 0,2         | 3           |

Pas de bouton de vitesse : comme les autres opérateurs ordinaires, il suit sa piste.

## 6. Critères particuliers

Aucun (les 4 critères standard, niveau repère 18).

## 7. Historique des simulations

| Date       | Commande                          | Verdict (1 / 2 / 3 / 4)                  | Valeurs                      | Remarque                                                                                                                           |
| ---------- | --------------------------------- | ---------------------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-02 | `npm run sim -- --object square`  | ✓ 100 % / ✓ 74 % / ✓ 80 % / n/a          | `weightScale` = 1            | 1re offre au niveau 14 en médiane. Gain faible à chaque fois (indice médian 1,00), mais sous 1 sur 74 % des niveaux après la prise |
| 2026-12-02 | `npm run sim` (tout le catalogue) | 18 objets sur 18 OK                      | inchangées                   | Réducteur visible 67 % → 58 % (une carte de plus au tirage) : dans la marge de bruit, à surveiller                                 |
| 2026-12-02 | `npm run tune -- square`          | contrôle ✓ 100 % / ✓ 75 % / ✓ 83 % / n/a | `weightScale` = 1 (inchangé) | les valeurs de départ respectent déjà les critères : rien à appliquer                                                              |

## 8. Décisions

- 2026-12-02, **piste du Multiplicateur** (auteur) : c'est ce qui rend le Carré intéressant face à l'Exposant, qui sait déjà faire A ^ 2.
- 2026-12-02, **déblocage permanent plutôt que bâtiment spécial** (agent) : même raison que l'Inverseur. En nombre limité, un opérateur d'appoint ne sert qu'en dernière étape ; posé sans limite, il se glisse au milieu des recettes.
- 2026-12-02, **arrivée au niveau 12, avant l'Exposant (21)** (agent) : sinon il ne ferait que doubler un outil déjà là. Des cibles de la table passent tôt par des carrés (base 324 = 18² au niveau 15).
- 2026-12-02, **modèle de coût** : indice unaire `down` seulement, `(√n, 0)` quand n est un carré parfait. Le carré d'un nombre est toujours plus grand que lui : pas d'indice `up`.

## 9. Retours de parties de test

-

Image de référence : [`square/offre.jpg`](square/offre.jpg) (la carte dans une offre de palier, à côté de l'Inverseur).
