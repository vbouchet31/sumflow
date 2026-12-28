# Copier-coller (`clipboard`)

> **État** : codé
> Copier, couper, coller, les plans partagés et l'outil Sélection ne sont plus là dès le début : ils arrivent ensemble par cette carte (issue 171).

## 1. Idée et effet

- **En une phrase** : débloque Copier, Couper, Coller, les Plans partagés et l'outil Sélection. Leur effet ne change pas, seule leur arrivée change.
- **Pourquoi il rend les parties différentes** : un grand confort de construction, à prendre contre un bâtiment ou une édition.
- **Reste libre dès le début** : démolir une zone (Démolir), sélectionner et déplacer un bâtiment, la pipette. Sans la carte, l'outil Sélection ne ferait que supprimer, comme Démolir : il arrive avec elle.
- **Exemples** :
  - une ligne qui fait 1 + 1 = 2 : copiée sur le gisement voisin, elle double la livraison en un clic ;
  - un plan reçu d'un autre joueur s'importe et se colle dès la carte prise ;
  - aux niveaux 1 à 5, l'usine tient en quelques tapis : copier ne ferait rien gagner. Au niveau 6 (cible 19, 100 nombres), doubler une ligne double déjà la livraison.

## 2. Carte

| Champ                     | Valeur                                                                 |
| ------------------------- | ---------------------------------------------------------------------- |
| Genre                     | `feature` tirable (`drawable: true`), effet `{ feature: 'clipboard' }` |
| Filet de sécurité         | `pity: 3`                                                              |
| Carte unique (`maxPicks`) | oui (1)                                                                |
| Prérequis                 | aucun                                                                  |
| Niveau minimum            | 6 (8 jusqu'au 2026-12-28)                                              |
| Courbe de poids de départ | `flat(5)`                                                              |
| **Niveau repère**         | 14                                                                     |

## 3. Bâtiment (si l'objet en est un)

Sans objet : la carte débloque des actions.

- **Image de référence** : `clipboard/offre.jpg` (le recto de la carte au magasin).
- **Icône** (choix de l'auteur, piste A) : un petit morceau d'usine en craie blanche et son double en jaune dans le cadre pointillé d'un collage (`render/copyArt.ts`). Pas deux carrés superposés : c'est le signe du Copieur.
- **Dos de la carte** : « Permet de **copier**, **couper** et **coller** une partie de ton usine. »
- **Avant la carte** : `Ctrl+C`, `Ctrl+X` et `Ctrl+V` ne font rien ; les boutons Copier, Couper, Coller, Créer un plan et Plans, ainsi que Menu › Plans partagés, sont cachés.
- **Fiche tutoriel** : démo animée. On glisse l'outil Sélection sur une ligne qui fait 1 + 1 = 2, on la copie, on la pose sur un autre gisement de 1 : deux lignes livrent des 2. Puis un cercle de craie entoure l'outil Sélection jusqu'à la première copie.

## 4. Éditions

Sans objet.

## 5. Boutons du régleur et bornes

| Bouton                       | Valeur de départ | Borne basse | Borne haute |
| ---------------------------- | ---------------- | ----------- | ----------- |
| Facteur de poids de la carte | 1                | 0,2         | 3           |

## 6. Critères particuliers

- Critère 2 « n/a » : effet non modélisé (`UNMODELED`), le modèle ne simule pas d'usine.
- Critère 4 « n/a » : carte à `maxPicks`.

## 7. Historique des simulations

Essais sur une maquette jetable, `flat(5)`, `pity: 3`, repère 14 :

| Date       | Niveau minimum | Première offre (médiane) | Visible avant le repère |
| ---------- | -------------- | ------------------------ | ----------------------- |
| 2026-12-26 | 6              | niveau 6                 | OK                      |
| 2026-12-26 | 8              | niveau 11                | OK                      |
| 2026-12-26 | 10             | niveau 13                | OK                      |
| 2026-12-26 | 12             | niveau 14                | 30 %, échec             |

Sur le vrai code (niveau 8) :

- 2026-12-26, `npm run sim -- --object clipboard` : ✓ 100 % / n/a / ✓ 100 % / n/a, première offre au niveau 11 (médiane).
- 2026-12-26, `npm run tune -- clipboard` : `weightScale` = 1, rien à changer.
- 2026-12-26, `npm run sim` complet : une carte de plus dans le tas rend les autres un peu plus rares. `negate` passe de 53 % à 40 % et `big-beacon` de 57 % à 43 % de parties où la carte est vue avant son repère (seuil 50 %). Ils sont donc « à revoir », comme `ephemeral-vein` qui l'était déjà.

- 2026-12-28, `npm run sim` complet (niveau 6, Trieur repoussé au niveau 13) : ✓ 100 % / n/a / ✓ 100 % / n/a, première offre au niveau 6 (médiane). Voir `docs/objets/sorter.md` pour le reste du catalogue.

## 8. Décisions

- 2026-12-28, **niveau minimum 8 → 6** (choix de l'auteur) : il remplace le Trieur au 1er magasin. Sans lui, le tas des niveaux 6 et 7 ne compterait que les 2 Éditions et Nombres livrés, et le 2e magasin pourrait montrer deux Éditions côte à côte (issue 116). Avec lui, le 1er magasin tire dans 4 cartes de 2 genres (Édition, fonction) et le test des 4 premiers magasins reste vert.

- Une seule carte pour les trois actions et les plans.
- Parties en cours : elles gardent la fonction si le joueur a déjà un plan. Une sauvegarde d'avant la carte se reconnaît à l'absence du champ `copyCard`. Les plans étant partagés entre les parties, avoir un plan ne suffit pas à débloquer une partie neuve.

## 9. Retours de parties de test

- Partie proposée : `?debug=1`, puis dans la console `__chalkflow.setLevel(6)` et `__chalkflow.forceOffer(['clipboard', 'burner'])`.
