# Copieur (`copier`)

> **État** : codé (simulé et réglé ; dessin C retenu et codé ; partie de test à faire)
> Reprise de la PR 40 (« Proposition 14 : Copieur »), écrite avant les cartes et les paliers. L'auteur (2026-12-01) : le refaire dans la nouvelle DA, l'intégrer aux offres de cartes, en **édition limitée** et **déblocage tardif** (il a l'air très puissant), équilibrer par les tests, et 3 propositions d'UI (carte recto verso, bâtiment en action) : [`copier-visuels.html`](copier-visuels.html).

## 1. Idée et effet

- **En une phrase** : un bâtiment 2×2 qui brûle le nombre reçu en **B** (n'importe lequel) pour sortir **deux copies** du nombre reçu en **A**, une sur chaque case du bas.
- **Pourquoi il rend les parties différentes** : il change la question « comment fabriquer 631 ? » en « comment en fabriquer **assez** ? ». Une ressource bon marché (des 1, des restes de ÷) devient du débit sur une ressource chère. Aucun autre bâtiment ne multiplie des items.
- **Exemples** :
  - Niveau 24, cible 631, une ligne en livre 1 par cycle. Avec un Copieur au bout et un extracteur de 1 sur B : **2** par cycle, pour un 1 brûlé. Sans lui : construire une deuxième ligne complète.
  - Deux Copieurs à la suite : **× 4**, si le second suit (il traite deux fois plus d'items que le premier).
  - Avec un ÷ : son reste (souvent inutile) sert de carburant, au lieu d'aller au Brûleur.

## 2. Carte

| Champ                     | Valeur                                                                                          |
| ------------------------- | ----------------------------------------------------------------------------------------------- |
| Genre                     | `special` (bâtiment compté, avec son édition d'origine)                                         |
| Filet de sécurité         | aucun : une édition limitée n'est jamais forcée (vu dans 78 à 88 % des parties avant le repère) |
| Exemplaires par carte     | **1**                                                                                           |
| Carte unique (`maxPicks`) | non : **2 prises au plus**, donc **2 Copieurs** dans la partie (« l'édition limitée »)          |
| Prérequis                 | ÷ débloqué (`requires: [{ building: 'divider' }]`)                                              |
| Niveau minimum            | **22**                                                                                          |
| Courbe de poids de départ | `[(22, 2), (30, 3), (45, 3)]` (rare : sous le Concaténateur et le Totaliseur)                   |
| **Niveau repère**         | 30 (`BENCHMARK_LEVELS`)                                                                         |

## 3. Bâtiment

| Champ                | Valeur                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opération            | `copy` (registre, `inputs: ['A', 'B']`, `outputs: ['Q', 'R']`) : `compute(a, b) = { Q: a, R: a }`. B est brûlé quelle que soit sa valeur (négatif, 0, `INT_MIN`, `INT_MAX`) ; A est copié tel quel, sans calcul, donc aucune saturation possible.                                                                                                                                                                                                                                                                                                                             |
| Pas de copie perdue  | un cycle ne démarre que si **les deux** sorties ont de la place (règle commune du registre, comme le ÷) et qu'il y a un A **et** un B.                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Empreinte et ports   | 2×2 pivotable, celle du ÷ : A en haut à gauche (faces N, O), B en haut à droite (N, E), une copie en bas à gauche (O, S) et une en bas à droite (S, E). Les ports de sortie portent une goutte claire sans lettre (les deux donnent la même copie).                                                                                                                                                                                                                                                                                                                           |
| Piste d'amélioration | **multiplicateur** (comme la PR 40)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Vitesse de base      | × 1 (bouton `speed` du régleur)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Infobulle            | « A », « Carburant (B) », « Copies » (les deux tampons de sortie ensemble), cycle, vitesse, édition.                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Dessin               | **Option C, deuxième essai** ([`copier-visuels.html`](copier-visuels.html)) : le rendu commun des bâtiments spéciaux (craie indigo `#3f5aa8`, cadre et clous, gouttes A et B, symbole ⧉ cerclé), plus une **barre de lumière jaune** qui descend du côté A et B vers le côté des copies au fil du cycle (`scan`, la progression du cycle). À l'arrêt : pas de barre. Dézoomé et avec « mouvement réduit » : pas de barre. Fin de cycle : l'éclair blanc commun, les deux copies sortent ensemble. Aucun nombre dessiné dans le bâtiment. Pas de touche (aucune lettre libre). |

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

Les 4 critères standard ; le critère 4 est « n/a » (prises limitées).

**Modèle de coût** (`src/simtools/copier.ts`) : une recette fait **un** item, elle ne sait pas dire « deux items pour un ». Le Copieur est donc un **débit**, calculé au-dessus du coût de l'item, comme la capacité des Balises. L'usine (capacité `G`) fait `x` cibles par seconde (coût `c` chacune) et `z` carburants (le 1 extrait, coût `r`) ; les Copieurs en font `z` cibles de plus. Limites : `c·x + r·z ≤ G`, `z ≤ K` (copies par seconde de tous les Copieurs) et `z ≤ (2^k − 1)·x` (`k` Copieurs à la suite multiplient au plus par `2^k`). On garde le meilleur `x + z` (petit programme linéaire, résolu sur ses sommets). Les tapis sont supposés suivre.

`OPERATION_HINTS.copy` est vide, et une opération sans indice n'est plus listée dans les prix (elle ne change aucune recette, elle ne ferait que découper le cache) : c'était déjà le cas, sans effet, du Totaliseur.

## 7. Historique des simulations

| Date       | Commande                                              | Verdict (1 / 2 / 3 / 4)          | Valeurs                                   | Remarque                                                                                                                                                                                                           |
| ---------- | ----------------------------------------------------- | -------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-12-01 | `npm run sim -- --object copier`                      | ✓ 100 % / ✓ 100 % / ✓ 88 % / n/a | `weightScale` = 1, `speed` = 1, repère 30 | 1re offre au niveau 25 en médiane. Indice médian après prise : 0,95 (une prise), 0,91 (deux), comme le Concaténateur (0,92) et loin de la Balise (0,79).                                                           |
| 2026-12-01 | `npm run sim` (tout le catalogue)                     | 16 objets sur 16 OK              | inchangées                                | aucune régression ; rythme des récompenses inchangé                                                                                                                                                                |
| 2026-12-01 | `npm run tune -- copier`                              | réglage et contrôle ✓            | inchangées (1 et 1)                       | contrôle sur d'autres graines : visible 78 %. Rien à appliquer.                                                                                                                                                    |
| 2026-12-01 | sensibilité : usine 2 fois, puis 4 fois plus petite   | ✓ / ✓ / ✓ 88 % / n/a             | inchangées                                | la puissance du Copieur dépend de la taille d'usine supposée : indice `object` 0,83 puis **0,66 à 0,75** (critère 1 toujours tenu). Un joueur qui n'a qu'une ou deux lignes le ressentira bien plus que le modèle. |
| 2026-12-01 | abus : sans limite de prises                          | ✓ / ✓ / ✓ / ✓ 9 %                | `maxPicks` retiré (essai, non gardé)      | l'indice descend jusqu'à 0,72 en fin de partie et baisse encore à chaque Copieur (chaîne × 2^k) : la limite à 2 exemplaires est ce qui le tient.                                                                   |
| 2026-12-02 | `npm run sim` après fusion de `main` (Filon éphémère) | 17 objets sur 17 OK              | inchangées                                | Copieur : ✓ 100 % / ✓ 100 % / ✓ 80 % / n/a, aucune régression                                                                                                                                                      |

## 8. Décisions

- 2026-12-01, **bâtiment spécial en édition limitée** (choix de l'agent, demande de l'auteur) : 1 exemplaire par carte, 2 prises au plus. Deux Copieurs à la suite donnent déjà × 4 ; sans plafond, la chaîne × 2^k écrase tout (voir l'essai « abus »).
- 2026-12-01, **tardif : niveau 22, après le ÷** : la copie ne vaut que si la cible coûte cher à fabriquer. Au niveau 22, les cibles dépassent 500 et demandent 4 à 6 opérations ; le ÷ fournit aussi des restes à brûler.
- 2026-12-01, **rare et jamais forcé** : poids 2 → 3, sans filet. Une édition limitée doit se mériter ; elle reste vue dans 78 à 88 % des parties avant le niveau 30.
- 2026-12-01, **B = n'importe quel nombre** plutôt que « B = 1 seulement » (piste de la PR 40) : la règle tient en une phrase, et brûler un reste de ÷ est une jolie synergie. À revoir si la partie de test le rend trop facile.
- 2026-12-01, **pas de changement moteur** : la PR 40 ajoutait une sortie `o2` ; le registre sait déjà sortir sur deux ports (`Q`, `R`, comme le ÷), avec la règle « pas de cycle sans place sur les deux ».
- 2026-12-01, **modèle de débit** dans le simulateur (§6), plutôt que `UNMODELED` : l'auteur voulait juger sa puissance, il fallait la mesurer.

- 2026-12-02, **dessin : option C, deuxième essai** (choix de l'auteur, qui aime la barre qui descend) : plus de nombres dans le bâtiment ni de fondu, comme les autres opérateurs. La barre est la jauge du cycle (`cycleLen`, longueur du cycle en cours, non sauvegardée : après un chargement, la barre revient au cycle suivant). Sur la carte et dans la barre de construction, elle est figée à mi-course.
- 2026-12-02, **édition limitée visible sur la carte** : champ `limited` de la carte. Recto : un ruban rayé « Édition limitée » en travers du coin. Verso : l'étiquette « Édition limitée » et « Exemplaire × 1 · 2 dans la partie ». Depuis l'issue 170 : pastille « 1 exemplaire » sur les deux faces, et « 2 au plus dans la partie » au verso ; le ruban, l'étiquette, puis cette dernière ligne ont été retirés, avec le champ `limited`.

## 9. Retours de parties de test

-

Image de référence (jeu réel) : [`copier/03-scene-cycle.jpg`](copier/03-scene-cycle.jpg) (six instants d'un cycle : la barre descend, les deux 2 sortent ensemble). Les autres captures (carte d'offre recto et verso au niveau 24, infobulle) ont été retirées du dépôt (issue 143).

Partie de test proposée : `?debug=1`, `setLevel(24)`, puis `forceOffer(['copier'])` ; poser le Copieur au bout d'une ligne, un extracteur de 1 sur B, et comparer le débit au Hub avec et sans.
