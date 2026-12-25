# Tampon (`eraser`)

> **État** : proposé (rien n'est codé)
> L'outil « Vider » (○, touche `C`, outil `clear` de la famille Retouche) n'est plus là dès le début : il devient le Tampon, un tampon effaceur de tableau, et arrive par cette carte.

## 1. Idée et effet

- **En une phrase** : débloque l'outil Tampon, qui efface tous les nombres d'une zone (tapis, ponts, bâtiments, stockages) sans rien démolir. L'effet ne change pas (`clearArea`), seuls le nom, l'icône et l'arrivée changent.
- **Pourquoi il rend les parties différentes** : une carte de confort, prise contre un bâtiment ou une édition.
- **Exemples** :
  - un Stockage garde sa première valeur tant qu'il n'est pas vide : sans issue, il refuse tout autre nombre. Sans la carte, il faut le démolir et le reposer ; avec, un coup de tampon ;
  - après avoir changé une ligne, les anciens nombres traînent sur les tapis : le tampon la remet à neuf ;
  - au début, les nombres en trop partent au Hub tout seuls : l'outil ne sert presque à rien.

## 2. Carte

| Champ                     | Valeur                                                              |
| ------------------------- | ------------------------------------------------------------------- |
| Genre                     | `feature` tirable (`drawable: true`), effet `{ feature: 'eraser' }` |
| Filet de sécurité         | `pity: 5`                                                           |
| Carte unique (`maxPicks`) | oui (1)                                                             |
| Prérequis                 | aucun                                                               |
| Niveau minimum            | 18, juste après le ÷ (à confirmer par l'auteur : 12, 18 ou 24)      |
| Courbe de poids de départ | `flat(4)`                                                           |
| **Niveau repère**         | 24                                                                  |

## 3. Bâtiment (si l'objet en est un)

Sans objet : la carte débloque un outil.

- **Icône** (choix de l'auteur) : le tampon en trait de craie blanc (piste A), le même dessin dans la barre, sur la carte et dans la démo.
- **Bouton** : « Tampon (C) ». **Aide de l'outil** : « Glisser : effacer les nombres d'une zone. Les bâtiments restent. »
- **Dos de la carte** : le nom et une phrase, « Efface tous les nombres d'une zone, sans rien démolir. » (texte à confirmer). Demande de l'auteur : ni genre, ni « Débloqué pour toute la partie », ni étiquettes « Nouveau » et « Unique », ni raccourci clavier. Reste à décider : cette carte seule, ou toutes les cartes.
- **Fiche tutoriel** : démo animée, une ligne × qui tourne, la zone glissée, la trace d'éponge existante, puis la ligne qui repart.

## 4. Éditions

Sans objet.

## 5. Boutons du régleur et bornes

| Bouton                       | Valeur de départ | Borne basse | Borne haute |
| ---------------------------- | ---------------- | ----------- | ----------- |
| Facteur de poids de la carte | 1                | 0,2         | 3           |

## 6. Critères particuliers

- Critère 2 « n/a » : effet non modélisé (`UNMODELED`), le modèle ne simule ni tapis ni nombres bloqués.
- Critère 4 « n/a » : carte à `maxPicks`.

## 7. Historique des simulations

Essais sur une maquette jetable, `npm run sim -- --object eraser`, repère 24. Effet sur les autres objets non mesuré.

| Date       | Niveau minimum | Poids et filet        | Première offre (médiane) | Vue avant le niveau 24 |
| ---------- | -------------- | --------------------- | ------------------------ | ---------------------- |
| 2026-12-25 | 12             | `flat(4)`, `pity: 5`  | niveau 15                | 100 %                  |
| 2026-12-25 | 18             | `flat(4)`, `pity: 5`  | niveau 19                | 100 %                  |
| 2026-12-25 | 24             | `flat(4)`, `pity: 5`  | niveau 26                | 0 %                    |
| 2026-12-25 | 12             | `flat(3)`, sans filet | niveau 16                | 80 %                   |
| 2026-12-25 | 18             | `flat(3)`, sans filet | niveau 25                | 43 %                   |
| 2026-12-25 | 24             | `flat(3)`, sans filet | niveau 32                | 0 %                    |

## 8. Décisions

- Proposé : avant la carte, le bouton est caché et `C` ne fait rien (`Tools.isAvailable('clear')`), sans migration des parties en cours, comme les Marqueurs.

## 9. Retours de parties de test

-
