# Grande balise (`big-beacon`)

> **État** : implémenté (2026-12-17), valeurs de départ, réglage en attente de l'accord de l'auteur
> Issue 123 : deux tailles de balise. La balise actuelle devient la **Petite balise** ; la **Grande balise** couvre une zone plus grande et brûle ses nombres deux fois plus vite. Choix de l'auteur après l'évaluation (commentaire de l'issue 123 du 2026-12-16) : portée 6, 1 s par nombre, mêmes pas d'édition, plafond partagé ; puis bâtiment 3×3, jamais dans le même magasin que la petite, outil séparé dans la barre.

## 1. Idée et effet

- **En une phrase** : une balise **3×3**, avec un cercle de rayon 7,5 depuis son centre (portée 6 au-delà du bord, 201 cases au lieu de 88) ; chaque nombre brûlé ne donne qu'**1 s** de lumière au lieu de 2.
- **Pourquoi il rend les parties différentes** : un vrai compromis. La grande couvre un gros îlot d'un coup, mais demande une ligne de combustible deux fois plus rapide (1 nombre/s). Par bâtiment accéléré, elle coûte environ 33 % de plus que la petite. Elle prend aussi plus de place : il faut lui réserver un emplacement 3×3.
- **Exemples** (usine de test de l'issue 123, graine 42, niveau 20, balise au meilleur endroit) :
  - Petite balise : 8 bâtiments accélérés pour 0,5 nombre/s (0,063 par bâtiment).
  - Grande balise 3×3 : 12 bâtiments accélérés pour 1 nombre/s (0,083 par bâtiment). Dans cette usine, le couloir central n'a que 2 rangées libres : une 3×3 n'y tient pas et doit se poser ailleurs. Une usine prévue pour elle (couloir de 3 rangées) retrouve environ 13.
  - Carte Édition légendaire posée dessus : + 0,5 sur 12 bâtiments (6 bâtiments gagnés), contre 4 sur la petite et 0,5 sur un opérateur seul.

## 2. Carte

| Champ                     | Valeur                                                                                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Genre                     | `beacon` (comme la petite), avec une taille : `{ kind: 'beacon', size: 'big' }`. Une carte = une grande balise numérotée, avec son nombre. Édition d'origine 85 / 10 / 5 |
| Filet de sécurité         | aucun (la petite garde `pity: 6`)                                                                                                                                        |
| Exemplaires par carte     | 1 balise                                                                                                                                                                 |
| Carte unique (`maxPicks`) | non : `maxPicks: 2` (`MAX_BIG_BEACONS`)                                                                                                                                  |
| Plafond partagé           | **5 balises en tout** (`MAX_BEACONS`), petites et grandes confondues : aucune carte Balise n'est offerte quand le joueur en a 5                                          |
| Magasin                   | **Jamais avec la Petite balise dans la même offre** : nouveau champ de carte `exclusiveGroup: 'beacon'`, respecté même quand la règle de diversité manque de cartes      |
| Prérequis                 | au moins une Petite balise possédée                                                                                                                                      |
| Niveau minimum            | 20                                                                                                                                                                       |
| Courbe de poids de départ | `[(20, 3), (24, 6), (30, 6), (40, 4.5)]`                                                                                                                                 |
| **Niveau repère**         | 26                                                                                                                                                                       |

## 3. Bâtiment

| Champ                | Valeur                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Règle                | Celle de la petite balise : n'accepte que son nombre (tiré de la même façon, jamais demandé par rien d'autre, jamais celui d'une autre balise), accélère opérateurs et extracteurs de sa zone, pas de cumul (la meilleure allumée gagne).                                                                                                                                                                                                                                                                          |
| Différences          | 3×3 ; `radius` 7,5 depuis le centre (portée 6) au lieu de 5 (portée 4) ; `burnSeconds` 1 au lieu de 2 ; réserve de 8 nombres (8 s de lumière, comme la petite).                                                                                                                                                                                                                                                                                                                                                    |
| Empreinte et ports   | **3×3** (type `big-beacon`), non pivotable, entrées `any` sur les 12 faces extérieures (`block(3)`, comme l'extracteur mais en entrée).                                                                                                                                                                                                                                                                                                                                                                            |
| Numérotation         | Une seule suite pour toutes les balises (1 à 5), dans l'ordre des prises.                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Manipulation         | Comme la petite : pas de copier, cartes Édition applicables.                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Piste d'amélioration | aucune                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Dessin               | Le pulsar de la petite, à l'échelle du 3×3, avec un **double anneau** autour du disque ; même craie par édition ; grande onde de zone jusqu'au rayon 7,5. Icône et carte d'offre : pulsar à double anneau.                                                                                                                                                                                                                                                                                                         |
| Barre d'outils       | **Un bouton « Balises »** (touche O, badge = balises libres) et un **bandeau de choix** au-dessus de lui : chaque balise libre, avec son numéro et son nombre (« Petite 565 », « Grande 1 204 »). O à nouveau passe à la suivante ; un clic dans le bandeau la choisit ; la balise posée en sort. Le bouton montre la balise choisie. Barre repliée : le bandeau se place au-dessus du bouton Production. Composant réutilisable `ChoiceStrip` (`src/ui/choiceStrip.ts`), prévu aussi pour les tapis (issue #141). |
| Renommage            | « Balise » devient « Petite balise » (« Beacon » devient « Small beacon ») ; la nouvelle : « Grande balise » (« Large beacon »). Textes FR/EN, aide, cartes, fiche `beacon.md`.                                                                                                                                                                                                                                                                                                                                    |

Image de référence (jeu réel) : [`big-beacon/jeu-pose-grande.jpg`](big-beacon/jeu-pose-grande.jpg) (pose d'une grande balise depuis le bandeau de choix, zone hachurée et cercle au compas).

## 4. Éditions

Mêmes pas que la petite (`BEACON_EDITION_STEP`), ajoutés à l'accélération de base (`boost`, 1,5) :

| Édition    | Accélération |
| ---------- | ------------ |
| Base       | × 1,5        |
| Brillante  | × 1,75       |
| Légendaire | × 2          |

Valable pour l'édition d'origine et pour une carte Édition appliquée. Le rayon et la consommation ne changent pas avec l'édition.

## 5. Boutons du régleur et bornes

| Bouton                         | Valeur de départ | Borne basse | Borne haute |
| ------------------------------ | ---------------- | ----------- | ----------- |
| Facteur de poids, `big-beacon` | 1                | 0,2         | 3           |

L'accélération (`boost`) reste un seul bouton, sur la carte `beacon`, commun aux deux tailles. Rayon, combustion et réserve sont des constantes (`BIG_BEACON`), fixées par la mesure de l'issue 123.

## 6. Critères particuliers

- **Modélisé** comme la petite (`COST.beacon`), avec une part plus grande : `share` 0,375 par grande balise (0,25 × 12 / 8, rapport des bâtiments couverts mesurés en 3×3), coût de 1 nombre/s. Plafond commun `maxShare` 1.
- Critère 4 « n/a » (carte à `maxPicks`). Les autres critères standard.
- Le simulateur ne voit pas une carte Édition posée sur une balise (il la compte sur un seul opérateur) : limite connue, la partie de test tranche.

## 7. Historique des simulations

| Date       | Commande                                                      | Verdict (1 / 2 / 3 / 4)                                | Valeurs                                              | Remarque                                                                                                                                |
| ---------- | ------------------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-15 | `npm run sim -- --object beacon` (part et combustion forcées) | ✓ / ✓ / ✓ / n/a pour chaque variante                   | portée 6 : `share` 0,375, 1 s ; portée 8 : 0,64, 1 s | évaluation avant code, toutes balises grandes : indice `once` 0,90 → 0,82 (portée 6), 0,72 (portée 8)                                   |
| 2026-12-17 | `npm run tune -- big-beacon`                                  | ✓ 100 % / ✓ 100 % / ✓ 63 % / n/a                       | `weightScale` 1 (inchangé)                           | après implémentation, graines de contrôle ; indice `object` 0,82 → 0,69 du niveau 20 au niveau 60 ; aucun autre objet ne change         |
| 2026-12-26 | `npm run sim`, graines 1, 1001 et 100001                      | critère 3 : ✓ 67 / 57 / 67 % (✗ 43 % avant, graines 1) | courbe × 1,5, `weightScale` 1                        | après la carte Copier-coller, qui rend les autres un peu plus rares ; le régleur proposait 1,07, trop juste sur d'autres graines (43 %) |

## 8. Décisions

- 2026-12-17, troisième retour de l'auteur : avec plusieurs balises en stock, le joueur choisit **laquelle** poser. Option C retenue : un seul bouton « Balises » et un **bandeau de choix** au-dessus (maquettes du bandeau sous la barre, au-dessus des tapis et repliée, retirées du dépôt avec l'issue 143 ; voir la PR 142). Remplace les deux outils séparés.

- 2026-12-16, second retour de l'auteur : **3×3** (lisible de loin) plutôt que 2×2 ; **jamais dans le même magasin** que la petite ; **outils séparés** dans la barre. Portée gardée à 6 au-delà du bord, donc rayon 7,5 depuis le centre. Mesure dans l'usine de test : 12 bâtiments accélérés (13 pour une 2×2).
- 2026-12-16, choix de l'auteur (issue 123) : **portée 6** (rayon 7), **1 s par nombre**, **mêmes pas d'édition**, **plafond partagé de 5 balises dont 2 grandes au plus**. Portée 8 écartée : moins chère par bâtiment que la petite à 1 s par nombre, et trop forte avec une carte Édition légendaire (9,5 bâtiments gagnés).
- Mesure (issue 123) : dans une usine réelle, la couverture grandit moins vite que la surface (8 → 13 → 19 bâtiments pour 88 → 172 → 284 cases), à cause des tapis (environ 40 % de la zone) et des cases à laisser libres devant les sorties. Captures : `docs/objets/beacon/grande-balise-portee*.jpg`.

## 9. Retours de parties de test

-
