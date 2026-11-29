# Téléporteur (`teleporter`)

> **État** : codé (réglage : le régleur garde les valeurs de départ ; partie de test à faire)
> Proposition de l'auteur (2026-11-29) : un bâtiment en deux morceaux, un départ et une arrivée, avec un tapis fictif entre les deux (invisible). Les items passent instantanément. Départ et arrivée sont des ronds. Un clic sur un point montre des pointillés vers l'autre. Objet très puissant : une paire à la fois, au compte-goutte, 5 au maximum, à partir d'un certain palier. Une couleur par paire. Aucun effet (édition) possible.

## 1. Idée et effet

- **En une phrase** : une paire de ronds colorés, un départ et une arrivée : tout item qui entre dans le départ ressort aussitôt par l'arrivée, où qu'elle soit sur la carte.
- **Pourquoi il rend les parties différentes** : on n'est plus obligé de tirer un tapis jusqu'à l'usine. On peut ramener une production lointaine, croiser un nœud de tapis sans pont, ou découper l'usine en îlots reliés par des paires. Comme il n'y en a que 5, il faut choisir où les mettre.
- **Exemples** :
  - Niveau 22, un gisement de 7 est à 40 cases du module qui en a besoin. Sans téléporteur : un tapis de 40 cases (et un détour pour croiser les autres lignes). Avec : un départ à la sortie de l'extracteur, une arrivée devant le module, 0 tapis entre les deux.
  - Un tapis très chargé coupe l'usine en deux : une paire passe par-dessus sans pont ni détour.
  - Deux îlots distincts (un d'additions, un de multiplications) échangent leurs produits par deux paires (une dans chaque sens), chacune avec sa couleur pour s'y retrouver.

## 2. Carte

| Champ                     | Valeur                                                                                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Genre                     | nouveau genre `teleporter` (`effect.kind`), à part : il ne gêne pas la règle de diversité des autres genres                                 |
| Filet de sécurité         | `pity: 6` (large : le poids fait déjà le gros du travail, le filet évite seulement de ne jamais la voir)                                    |
| Exemplaires par carte     | une carte = une paire (1 départ et 1 arrivée). Le nombre de paires possédées se lit dans les choix (comme les filtres du Trieur), sans état |
| Carte unique (`maxPicks`) | non : `maxPicks: 5`. La carte revient à chaque palier tant qu'on en a moins de 5, et se cumule                                              |
| Prérequis                 | aucun autre que le niveau                                                                                                                   |
| Niveau minimum            | 18 (3 paliers par niveau depuis le 16 : assez d'offres pour que 5 paires arrivent au compte-goutte)                                         |
| Courbe de poids de départ | `[(18, 3), (26, 4), (40, 4)]` : plus rare que la plupart des objets (5 à 6), pour qu'une paire ne sorte pas à chaque palier                 |
| **Niveau repère**         | 24                                                                                                                                          |

## 3. Bâtiment

Deux types de bâtiment, `teleport-in` (départ) et `teleport-out` (arrivée), liés par un numéro de paire (0 à 4) porté par chaque pièce.

| Champ                | Valeur                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Règle                | Pas d'opération du registre, pas de calcul, pas de tampon. Un item qui arrive au départ est **tout de suite** remis à l'arrivée de la même paire (même tick), par ses faces de sortie, en tournant (round-robin) entre celles qui mènent quelque part, avec la priorité de sortie si elle est réglée. La valeur ne change jamais.                                                                                                                                                                                                        |
| Cas limites          | Pas d'arrivée posée, ou arrivée sans place pour sortir : le départ **refuse** l'item, qui attend sur son tapis (rien ne se perd, rien ne se stocke). Une arrivée collée à un départ (même paire ou autre) ne chaîne pas : une garde de ré-entrée refuse l'item, jamais de récursion infinie. Débit : celui des tapis (une arrivée à 4 sorties peut en nourrir 4 à la vitesse du tapis) ; la liaison directe d'un bâtiment à l'autre garde la limite d'un item par tick et par face.                                                      |
| Empreinte et ports   | **1×1**, non pivotable. Départ : entrée `in` sur ses 4 faces. Arrivée : sortie `out` sur ses 4 faces (comme l'extracteur : `anyRole`). Aucun bouton de réglage.                                                                                                                                                                                                                                                                                                                                                                          |
| Pose                 | Un seul outil « Téléporteur » (touche K) : un clic pose le **départ** (un fantôme, pas encore sur la carte), un second clic pose l'**arrivée** ; les deux entrent sur la carte en **une seule action annulable**. Échap (ou changer d'outil) entre les deux clics retire le départ : aucune pièce orpheline possible. Une paire à la fois, la suivante libre (le numéro de la paire est celui de sa couleur). Pendant la pose, un pointillé relie le départ au fantôme de l'arrivée. L'outil se range quand la dernière paire est posée. |
| Manipulation         | Se déplace (la paire reste liée), annulation et rétablissement comme les autres. **Démolir une pièce démolit la paire** (les deux pièces redeviennent libres : jamais d'orphelin). Pas de copier (pièces en nombre limité) ; un couper-coller de zone les laisse en place. Pas d'édition. La pipette donne l'outil.                                                                                                                                                                                                                      |
| Clic                 | Un clic sur une pièce (sans outil) la sélectionne : **pointillés** de son centre au centre de l'autre pièce, dans la couleur de la paire, qui défilent du départ vers l'arrivée (fixes avec « mouvement réduit »), avec des chevrons de sens. Si l'autre pièce est hors écran : un repère à son numéro au bord de l'écran, et un bouton « Aller à l'autre point » dans la bulle. L'info-bulle dit « Téléporteur 2 : départ » et la distance à l'autre point.                                                                             |
| Piste d'amélioration | aucune (instantané)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Vitesse              | instantanée, limitée par les tapis                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Couleurs             | une couleur **pastel** par paire, fixe selon son numéro, **plus un chiffre** (1 à 5) sur une pastille, pour ne pas dépendre de la couleur seule : 1 ciel `#8fd5f2`, 2 rose `#f6a9cf`, 3 pistache `#b4e58f`, 4 abricot `#ffc78a`, 5 lavande `#c9b3f4`.                                                                                                                                                                                                                                                                                    |
| Dessin               | **Spirale à la craie** dans un rond (décision de l'auteur) : le départ et l'arrivée sont la même spirale tournée dans l'autre sens, cœur plein (départ) ou creux (arrivée). Le sens se lit surtout au tapis qui arrive sur la pièce ou qui en repart. Anneau extérieur et spirale à la couleur de la paire, pastille de numéro sous le niveau de zoom lisible (`LOD.buildingText`). Icône d'outil et carte d'offre : le couple départ, arrivée, relié par un pointillé. Touche K.                                                        |

### Visuels

Maquettes d'origine : `docs/objets/teleporter-visuels.html` (3 styles). **Le style B, la spirale, a été retenu** par l'auteur (2026-11-29), avec des couleurs plus pastel que celles des maquettes.

## 4. Éditions

Aucune. Les cartes Édition ne s'appliquent pas aux téléporteurs (pas de vitesse à améliorer) et la carte ne donne jamais d'édition d'origine (ce n'est pas un bâtiment spécial : pas de `SPECIAL_EDITION_ODDS`).

## 5. Boutons du régleur et bornes

| Bouton                         | Valeur de départ | Borne basse | Borne haute |
| ------------------------------ | ---------------- | ----------- | ----------- |
| Facteur de poids, `teleporter` | 1                | 0,2         | 3           |

Pas de bouton de vitesse : rien à régler.

## 6. Critères particuliers

- Va dans `UNMODELED` : le modèle de coût ne simule ni tapis ni distances, donc le téléporteur ne change aucun coût. Critère 2 « n/a », critère 1 à 1 (sans effet mesurable).
- Critère 3 (visible avant le niveau 24) jugé normalement.
- Critère 4 : « n/a » (carte à `maxPicks`).
- Le simulateur dit **quand** on voit la carte, pas si 5 paires sont trop ou pas assez : la partie de test tranche, avec `maxPicks` et le poids comme leviers.

## 7. Historique des simulations

| Date       | Commande                             | Verdict (1 / 2 / 3 / 4)       | Valeurs             | Remarque                                                          |
| ---------- | ------------------------------------ | ----------------------------- | ------------------- | ----------------------------------------------------------------- |
| 2026-11-29 | `npm run sim -- --object teleporter` | ✓ 100 % / n/a / ✓ 100 % / n/a | `weightScale` 1     | 1re offre au niveau 18 ; les 10 objets passent, aucune régression |
| 2026-11-29 | `npm run tune -- teleporter`         | réglage et contrôle ✓         | `weightScale` 1 → 1 | rien à changer ; critère 4 n/a (carte à `maxPicks`)               |

## 8. Décisions

- 2026-11-29, **plan validé** (« ok » avec trois changements de l'auteur) :
  - **Spirale** (style B) plutôt que cible ou disque : le sens entrée ou sortie se reconnaît au tapis qui arrive ou qui repart.
  - **Pose atomique** : on place l'entrée puis la sortie ; abandonner en cours retire l'entrée. Aucun orphelin possible : démolir une pièce démolit la paire, et la paire entre et sort de la carte en une action annulable.
  - **Couleurs pastel** (voir la section 3).
- Deux types de bâtiment liés par un numéro de paire (`Building.pair`), plutôt qu'un seul type à deux modes : l'empreinte, les ports et `anyRole` sont par type.
- 1×1 plutôt que 2×2 : un rond tient dans une case.
- Transfert sans tampon : la cible `teleport` de `resolveTarget` appelle `pushOut` sur l'arrivée dans le même tick, ou le départ refuse. Rien à sauvegarder, rien ne se perd.
- Le nombre de paires possédées se lit dans les choix (comme les filtres du Trieur) : `ownedPairs`. Seul le numéro de paire des pièces est sauvegardé ; `validateSave` exige une pièce de chaque sorte par paire et une paire possédée.
- Nouveau genre de carte `teleporter` (et non `special`) : pas d'édition d'origine, pas de gêne pour la diversité. Niveau 18, poids `[(18,3), (26,4), (40,4)]`, `maxPicks: 5`, `pity: 6`, repère 24.
- Touche K ; touche J était prise par le satellite.

## 9. Retours de parties de test

- Partie de test proposée : `?debug=1`, `__sumflow.setLevel(19)`, `__sumflow.grant('teleporter')` (jusqu'à 5 fois), puis K : départ, arrivée ; clic sur une pièce pour les pointillés. `__sumflow.placeTeleporter(x1, y1, x2, y2)` pose une paire d'un coup.
