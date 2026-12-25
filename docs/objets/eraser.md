# Tampon (`eraser`)

> **État** : codé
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
| Niveau minimum            | 18, juste après le ÷                                                |
| Courbe de poids de départ | `flat(4)`                                                           |
| **Niveau repère**         | 24                                                                  |

## 3. Bâtiment (si l'objet en est un)

Sans objet : la carte débloque un outil.

- **Image de référence** : `eraser/offre.jpg` (le dos de la carte au magasin).
- **Icône** (choix de l'auteur) : le tampon en trait de craie blanc (piste A), le même dessin dans la barre, sur la carte et dans la démo.
- **Bouton** : « Tampon (C) ». **Aide de l'outil** : « Glisser : effacer les nombres d'une zone. Les bâtiments restent. »
- **Dos de la carte** (choix de l'auteur) : le genre (« Fonction »), le nom et une phrase, « Efface tous les nombres d'une zone, sans rien démolir. » Ni « Débloqué pour toute la partie », ni étiquettes, ni raccourci clavier (`plainBack` dans `src/config/cards.ts`). Les autres cartes suivront (issue 170).
- **Fiche tutoriel** : démo animée. On change de ligne : l'extracteur de 1 est démoli, ses vieux 1 restent sur le tapis, un coup de Tampon les efface, le nouveau tapis est branché et seuls des 2 arrivent au Hub. La touche `C` est dite dans le texte de la fiche. Puis un cercle de craie entoure l'outil jusqu'à son premier usage.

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

Essais sur une maquette jetable, `npm run sim -- --object eraser`, repère 24.

| Date | Niveau minimum | 18, juste après le ÷ |
| ---------- | -------------- | --------------------- | ------------------------ | ---------------------- |
| 2026-12-25 | 12 | `flat(4)`, `pity: 5` | niveau 15 | 100 % |
| 2026-12-25 | 18 | `flat(4)`, `pity: 5` | niveau 19 | 100 % |
| 2026-12-25 | 24 | `flat(4)`, `pity: 5` | niveau 26 | 0 % |
| 2026-12-25 | 12 | `flat(3)`, sans filet | niveau 16 | 80 % |
| 2026-12-25 | 18 | `flat(3)`, sans filet | niveau 25 | 43 % |
| 2026-12-25 | 24 | `flat(3)`, sans filet | niveau 32 | 0 % |

Sur le vrai code (niveau 18, `flat(4)`, `pity: 5`) :

- 2026-12-25, `npm run sim` avec et sans la carte : ✓ 100 % / n/a / ✓ 100 % / n/a, première offre au niveau 19 (médiane). Aucun verdict ne change pour les autres objets (Réducteur et Filon éphémère étaient déjà « à revoir » sur `main`).
- 2026-12-25, `npm run tune -- eraser` : `weightScale` = 1, rien à changer.

## 8. Décisions

- Niveau 18 : après le ÷, premier bâtiment dont une sortie peut se bloquer. Écartés : 12 (encore peu utile) et 24 (après le Stockage, trop tard).
- Avant la carte, le bouton est caché et `C` ne fait rien (`Tools.isAvailable('clear')`), sans migration des parties en cours, comme les Marqueurs.

## 9. Retours de parties de test

- Partie proposée : `?debug=1`, puis dans la console `__chalkflow.setLevel(18)` et `__chalkflow.forceOffer(['eraser', 'burner'])`.
