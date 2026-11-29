# Téléporteur (`teleporter`)

> **État** : proposé (plan à valider par l'auteur)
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

| Champ                | Valeur                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Règle                | Pas d'opération du registre, pas de calcul, pas de tampon. Un item qui arrive au départ est **tout de suite** remis à l'arrivée de la même paire (même tick), par ses faces de sortie, en tournant (round-robin) entre celles qui mènent quelque part, avec la priorité de sortie si elle est réglée. La valeur ne change jamais.                                                                                                                                                                                                 |
| Cas limites          | Pas d'arrivée posée, ou arrivée sans place pour sortir : le départ **refuse** l'item, qui attend sur son tapis (rien ne se perd, rien ne se stocke). Une arrivée seule ne fait rien. Une arrivée collée à un départ (même paire ou autre) enchaîne ; une boucle est coupée par une garde de ré-entrée (l'item attend), jamais de récursion infinie. Débit : celui des tapis (une arrivée à 4 sorties peut en nourrir 4 à la vitesse du tapis), la liaison d'un bâtiment à l'autre garde la limite d'un item par tick et par face. |
| Empreinte et ports   | **1×1**, non pivotable. Départ : entrée `in` sur ses 4 faces. Arrivée : sortie `out` sur ses 4 faces (comme l'extracteur : `anyRole`). Aucun bouton de réglage.                                                                                                                                                                                                                                                                                                                                                                   |
| Pose                 | Un seul outil « Téléporteur » dans la barre : il pose la pièce manquante de la paire courante (le départ d'abord, puis l'arrivée). La touche K (ou la pastille de couleur dans la barre) passe à la paire suivante. Une pièce à la fois (pas de rangée par glisser). Pendant la pose de l'arrivée, un pointillé relie le départ au fantôme.                                                                                                                                                                                       |
| Manipulation         | Se déplace (la paire reste liée), se démolit (la pièce redevient libre, la paire est simplement incomplète), annulation et rétablissement comme les autres. Couper-coller oui, **copier non** (pas de doublon de pièce, comme un bâtiment spécial sans exemplaire libre). Pas d'édition (`editionCapable` faux).                                                                                                                                                                                                                  |
| Clic                 | Un clic sur une pièce (sans outil) la sélectionne : **pointillés** de son centre au centre de l'autre pièce, dans la couleur de la paire, défilant du départ vers l'arrivée (fixes si « mouvement réduit »), avec 3 petits chevrons de sens. Hors écran : une flèche au bord de l'écran vers l'autre pièce, et un bouton « Aller à l'autre point » dans la bulle. L'info-bulle dit « Téléporteur 2, départ : arrivée à 9 cases » ou « arrivée non posée ».                                                                        |
| Piste d'amélioration | aucune (instantané)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Vitesse              | instantanée, limitée par les tapis                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Couleurs             | une couleur par paire, fixe selon son numéro, **plus un chiffre** (1 à 5) pour ne pas dépendre de la couleur seule : 1 cyan `#4cc9f0`, 2 magenta `#f15bb5`, 3 citron vert `#9ef01a`, 4 orange `#ff9f1c`, 5 violet `#b388ff` (plus vives que les craies des items).                                                                                                                                                                                                                                                                |
| Dessin               | voir « Visuels » ci-dessous. Recommandation : style C. Départ : disque plein de la couleur de la paire, 4 encoches qui entrent, chiffre au centre. Arrivée : anneau creux, 8 rayons qui sortent, chiffre au centre. Sous le seuil de détail (`LOD.buildingText`), le disque (départ) et l'anneau (arrivée) restent lisibles. Icône d'outil : le couple disque et anneau. Touche K.                                                                                                                                                |

### Visuels

Maquettes : `docs/objets/teleporter-visuels.html` (3 styles, 5 paires, scène avec une paire cliquée, carte d'offre, fantôme de pose).

- **A, cible à chevrons** : anneau, chevrons qui entrent ou sortent, centre plein ou creux, pastille de numéro.
- **B, spirale** : spirale vers le centre (départ) ou vers l'extérieur (arrivée), pastille de numéro.
- **C, disque et anneau (recommandé)** : plein contre creux, chiffre au centre. Seul style où départ et arrivée restent distincts en dézoomant.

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

| Date | Commande | Verdict (1 / 2 / 3 / 4) | Valeurs | Remarque |
| ---- | -------- | ----------------------- | ------- | -------- |

## 8. Décisions

- 2026-11-29, **proposition** (en attente d'un « ok ») :
  - Deux types de bâtiment liés par un numéro de paire, plutôt qu'un seul type à deux modes : l'empreinte, les ports et le dessin diffèrent, et `anyRole` du jeu est par type.
  - 1×1 plutôt que 2×2 : un rond tient dans une case, on le glisse partout, et 2×2 (8 faces) encombrerait la carte.
  - Transfert sans tampon, refusé si l'arrivée ne peut pas sortir l'item : fidèle à « instantané », aucun état à sauvegarder, rien ne se perd.
  - Nombre de paires lu dans les choix (`picks`), comme les filtres du Trieur : pas de nouvel état, sauvegarde inchangée à part le numéro de paire des pièces.
  - Nouveau genre de carte `teleporter` et non `special` : pas d'édition d'origine, et pas de gêne pour la diversité.

## 9. Retours de parties de test

-
