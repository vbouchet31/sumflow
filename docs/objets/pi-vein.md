# Filon π (`pi-vein`)

> **État** : codé (2026-12-03 ; le régleur garde les valeurs de départ ; partie de test à faire)
> Proposition de l'auteur (2026-12-02) : un filon qui sort les chiffres de π dans l'ordre. Pour être intéressant, il faut avoir le Trieur, et il doit arriver assez tôt pour que certains chiffres ne soient pas encore extractibles. Préparé par le commit « offres dès le niveau 5, Trieur dès le niveau 5 sans le × » (`docs/objets/sorter.md` §8).

## 1. Idée et effet

- **En une phrase** : un filon 3×3, à poser où l'on veut, qui sort **les chiffres de π dans l'ordre** (3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5…), au débit d'un extracteur.
- **Pourquoi il rend les parties différentes** :
  - il donne **tôt** des chiffres encore bloqués (5 à 9) et le **0**, qu'on ne fabrique pas avant le − (niveau 15) ;
  - mais **en vrac** : il faut des Trieurs pour garder le bon chiffre, et décider quoi faire du reste (le Hub avale tout, ou une chaîne de Trieurs « = 7 », « = 8 », « = 9 ») ;
  - un petit casse-tête de tri, au moment où le joueur découvre le Trieur.
- **Fenêtre utile** (chiffres extractibles d'après `LEVEL_TABLE`) :

| Niveau joué | Chiffres extractibles | Apport du Filon π |
| ----------- | --------------------- | ----------------- |
| 6           | 1 à 3                 | 4 à 9, et 0       |
| 7 et 8      | 1 à 4                 | 5 à 9, et 0       |
| 9 et 10     | 1 à 5                 | 6 à 9, et 0       |
| 11 et 12    | 1 à 6                 | 7 à 9, et 0       |
| 13          | 1 à 7                 | 8, 9 et 0         |
| 14          | 1 à 8                 | 9 et 0            |
| 15 et plus  | tous (0 par le −)     | plus rien de neuf |

- **Exemples** :
  - Niveau 6, cible 19 (chiffres 1 à 3). Sans le filon : `((3+3)+(3+3))+1+3+3`, 6 additions. Avec : un Trieur « = 9 » sur le filon donne des 9 (14 % du débit), un autre « = 1 » des 1 : `(9+9)+1`, 2 additions.
  - Niveau 8, cible 35 (chiffres 1 à 4, × débloqué). Sans : `(4+3)×(4+1)`. Avec : `7 × 5`, un Trieur « = 7 » et un « = 5 », plus de pré-additions.
  - Avant le niveau 15, une chaîne « = 0 » donne des 0 pour un terme d'amélioration ou un réglage qui en demande (aucune autre source).

## 2. Carte

| Champ                     | Valeur                                                                                                                        |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Genre                     | `unlock` tirable (débloque le bâtiment `pi-vein`), comme le Trieur et le Brûleur ; un seul sur la carte à la fois             |
| Filet de sécurité         | `pity: 3` : forcé après 3 offres sans lui pendant qu'il est disponible (il doit tomber dans sa fenêtre utile, niveaux 6 à 14) |
| Exemplaires par carte     | 1 filon                                                                                                                       |
| Carte unique (`maxPicks`) | oui (1)                                                                                                                       |
| Prérequis                 | carte `sorter` prise                                                                                                          |
| Niveau minimum            | 6                                                                                                                             |
| Courbe de poids de départ | `[(6, 6), (13, 6), (16, 2), (19, 0)]` : fort pendant la fenêtre utile, puis il s'efface (plus aucun chiffre neuf après le 15) |
| **Niveau repère**         | 10                                                                                                                            |

## 3. Bâtiment

| Champ                | Valeur                                                                                                                                                                                                                                                                                         |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Règle                | Pas d'opération. Un bâtiment 3×3 qui **extrait lui-même** (comme le Filon éphémère) : à chaque item, il sort le chiffre suivant de la suite, puis avance. La suite : les **100 premiers chiffres de π** (le 3, puis 99 décimales), puis elle recommence. Chiffres de 0 à 9, jamais de négatif. |
| Suite                | 3141592653 5897932384 6264338327 9502884197 1693993751 0582097494 4592307816 4062862089 9862803482 5342117067 (un cycle : 0 ×8, 1 ×8, 2 ×12, 3 ×12, 4 ×10, 5 ×8, 6 ×9, 7 ×8, 8 ×12, 9 ×14 ; premier 0 au 33e chiffre)                                                                          |
| Blocage              | Si toutes les sorties sont pleines, il attend : le chiffre suivant n'est pas perdu, la suite reprend là où elle s'est arrêtée.                                                                                                                                                                 |
| État sauvegardé      | la position dans la suite (0 à 99), la carte en main ou posée.                                                                                                                                                                                                                                 |
| Pose                 | Sur toute zone libre 3×3, comme un bâtiment ordinaire (outil générique, fantôme centré). Bouton « Filon π » (sans touche) dans la famille Production. Déjà posé : le fantôme est rouge et l'indication dit « glisse-le pour le déplacer, ou démolis-le pour le reprendre ».                    |
| Manipulation         | **Permanent** : se déplace comme un bâtiment (glisser sans outil), démolir le **remet en main** (rien n'est stocké : la carte dit s'il est posé), pose et démolition s'annulent. Jamais copié, et un couper le laisse en place (comme la Balise).                                              |
| Empreinte et ports   | 3×3, non pivotable, sorties sur toutes les faces (comme l'extracteur).                                                                                                                                                                                                                         |
| Piste d'amélioration | celle de l'**extracteur** : même débit qu'un extracteur (`extractorRate` : améliorations, édition, Balise).                                                                                                                                                                                    |
| Vitesse de base      | × 1 du débit d'un extracteur (constante `PI_VEIN.rateFactor`, réglée à la main après la partie de test).                                                                                                                                                                                       |
| Dessin               | Un gisement à la craie **turquoise**, un grand **π** au centre ; sous le π, les 3 prochains chiffres en petit (« 1 5 9 »), qui défilent. Détails (survol ou clic) : « Prochains chiffres : 1 5 9 2 6 », position dans la suite.                                                                |

## 4. Éditions

| Édition    | Effet                                       |
| ---------- | ------------------------------------------- |
| Brillante  | effet commun de l'extracteur : débit × 1,25 |
| Légendaire | effet commun de l'extracteur : débit × 1,5  |

Pas d'édition d'origine (une seule carte, pas de tirage d'édition). Les cartes Édition s'appliquent dessus.

## 5. Boutons du régleur et bornes

| Bouton                      | Valeur de départ | Borne basse | Borne haute |
| --------------------------- | ---------------- | ----------- | ----------- |
| Facteur de poids, `pi-vein` | 1                | 0,2         | 3           |

Pas de bouton de vitesse : le modèle de coût ne voit pas l'effet (voir §6). Le facteur de débit (`PI_VEIN.rateFactor`) et la longueur de la suite sont des constantes, réglées à la main après la partie de test.

## 6. Critères particuliers

- **`UNMODELED`** : le modèle de coût ne simule ni un tapis de chiffres mélangés ni le tri. Critère 2 « n/a », critère 1 reste à 1 (comme le Trieur).
- **Critère 3 (visible)** : jugé, repère 10, avec le plancher standard (50 % des parties).
- **Critère 4** : n/a (carte unique).
- La partie de test tranche l'intérêt réel : débit utile d'un chiffre (environ 10 % du débit d'un extracteur), envie de poser des Trieurs.

## 7. Historique des simulations

| Date       | Commande                          | Verdict (1 / 2 / 3 / 4)         | Valeurs           | Remarque                                                                                                                                                  |
| ---------- | --------------------------------- | ------------------------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-03 | `npm run sim -- --object pi-vein` | ✓ 100 % / n/a / ✓ 100 % / n/a   | `weightScale` = 1 | 1re offre au niveau 6 en médiane (dès qu'il est disponible) ; pris dans 85 % des parties `random`                                                         |
| 2026-12-03 | `npm run sim` (tout le catalogue) | `pi-vein` OK ; 19 objets sur 19 | inchangées        | Filtres du Trieur : 1re offre un niveau plus tard (13 → 14, 17 → 18), visibles 93 % et 90 %. Rythme et temps total inchangés                              |
| 2026-12-03 | `npm run tune -- pi-vein`         | réglage et contrôle ✓           | 1 → 1             | rien à appliquer ; aucune régression. Sur les graines de contrôle, le Filon éphémère reste « à revoir » (critère 2 : 29 %), avant comme après : sans lien |

## 8. Décisions

- 2026-12-02, **préparation** (accord de l'auteur) : offres dès le niveau 5 et Trieur dès le niveau 5 sans le ×, pour que le Filon π puisse arriver dès le niveau 6.
- 2026-12-02, **proposition** (à valider) :
  - **prérequis strict** (carte `sorter` prise) plutôt qu'un Trieur « garanti à l'offre suivante » : pas de nouveau mécanisme de tirage ;
  - **un bâtiment qui extrait lui-même**, au débit d'un extracteur, plutôt qu'un gisement sur lequel poser un extracteur : on réutilise la pose et le dessin du Filon éphémère ;
  - **permanent et déplaçable** (démolir le remet en main) : un objet de début de partie, qu'on doit pouvoir réorganiser ;
  - **suite des 100 premiers chiffres, en boucle** : assez longue pour contenir chaque chiffre au moins 8 fois, dont le 0 ;
  - **courbe qui s'éteint au niveau 19** : après le 15, il n'apporte plus aucun chiffre neuf.

- 2026-12-02, **plan validé par l'auteur** (« Go »).
- 2026-12-03, **code** :
  - **carte `unlock`** plutôt qu'un nouveau genre `pi` : le chemin du Trieur et du Brûleur (outil générique, pose, déplacement, annulation, sauvegarde) suffit, avec une seule règle en plus dans `canPlaceType` et `canRestore` : **un seul sur la carte** ;
  - **position dans la suite dans l'état de la partie** (`GameState.piPos`, sauvegardée, absente des anciennes sauvegardes = 0), pas sur le bâtiment : déplacé ou démoli puis reposé, il reprend où il s'était arrêté, sans rien ajouter au journal d'annulation ni au presse-papiers ;
  - **sol** : comme tout bâtiment (gisement compris), pas de règle « sol nu » propre ;
  - **filet de sécurité hors saison** (pour tout le catalogue) : une carte dont la courbe de poids vaut 0 à ce niveau n'est ni comptée ni forcée. Sans cette règle, un Filon π refusé serait revenu de force toutes les 3 offres après le niveau 19 ;
  - **Balise** : elle accélère aussi le Filon π (`isAccelerable`), comme un extracteur ;
  - **pas de touche** : les lettres libres restent pour plus tard (comme le Carré) ;
  - **barre de construction** : un outil de plus ; tout débloqué, la barre en icônes demande environ 1 500 px (1 840 px avec les noms), sinon elle se replie en familles. Les tests e2e qui supposaient 1 280 px sont recalés.

## 9. Retours de parties de test

-
