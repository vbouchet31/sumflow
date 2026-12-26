# Filon éphémère (`ephemeral-vein`)

> **État** : en révision (issue 189). Le filon sort désormais au débit d'un extracteur normal pendant 2 minutes ; la quantité fixe (15 % du niveau, `share`) et ce qui en parle ci-dessous ne s'appliquent plus. À fusionner après la PR 188.
> Proposition de l'auteur (2026-12-01), en réponse à la PR 35 (filons riches ×2, jugés peu utiles : on est rarement limité par la vitesse des filons). À la place : une carte d'offre qui donne **un filon d'une valeur précise**, choisie au moment de l'offre selon les objectifs ; **durée limitée**, le minuteur part **à la pose** ; on n'est pas obligé de le poser tout de suite ; la carte peut revenir plusieurs fois avec d'autres valeurs. Les maquettes (`01` à `11` : offre, tirages, pose, minuteurs, fin, fondu, infobulle) et les captures du jeu (`jeu-1` à `jeu-6`) ont été retirées du dépôt (issue 143) ; les choix qu'elles ont permis sont notés ci-dessous.

## 1. Idée et effet

- **En une phrase** : un filon doré qui donne directement un nombre demandé (la cible d'un niveau, ou un terme d'amélioration), à poser où l'on veut, et qui s'efface 2 minutes après la pose.
- **Pourquoi il rend les parties différentes** :
  - un **choix de moment** : le poser maintenant, ou le garder pour le niveau 19 dont la carte annonce la cible ;
  - un **choix de place** : pas de gisement imposé, on le pose au bout d'une ligne déjà prête, ou au bord du Hub ;
  - un **petit défi de débit** : à partir du niveau 22, il sort plus vite qu'un tapis ; il faut deux sorties pour tout récupérer.
- **Pourquoi pas un extracteur normal** : un extracteur sort déjà 72 nombres/s au niveau 18 (capacité × vitesse du tapis). Un filon de la cible à ce débit finirait le niveau (3 750) en moins d'une minute. Le filon a donc **son propre débit**, calculé pour un bonus fixe.
- **Exemples** (graine 42) :
  - Niveau 18, cible 622, quantité 3 750. Le filon de 622 donne **≈ 560 nombres en 2 min** (4,7/s, un tapis suffit), soit 15 % du niveau : environ **1,5 min** de gagnée sur un niveau d'environ 10 min.
  - Même offre, la carte tombe sur **743, cible du niveau 19**. On la garde : au niveau 19 elle donne ≈ 680 nombres (15 % de 4 500).
  - Niveau 26 (quantité 8 630) : ≈ 1 290 nombres en 2 min, soit 10,8/s pour des tapis à 8,2/s. Avec une seule sortie, on n'en récupère que ≈ 980.

## 2. Carte

| Champ                     | Valeur                                                                                                                                                                             |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Genre                     | nouveau genre `vein` (`effect.kind`), à part comme `beacon` : une carte = un filon, avec sa valeur et son objectif, tirés avec l'offre                                             |
| Filet de sécurité         | aucun (`pity` absent) : un bonus ponctuel, pas un objet qu'il faut voir                                                                                                            |
| Exemplaires par carte     | 1 filon                                                                                                                                                                            |
| Carte unique (`maxPicks`) | non (illimitée) ; **2 filons en main au plus** (`maxHeld`) : la carte n'est plus proposée tant qu'on en tient 2 non posés. Les filons posés ne comptent pas (démolir ne rend rien) |
| Prérequis                 | aucun (hors niveau minimum)                                                                                                                                                        |
| Niveau minimum            | 12 (avant, 15 % d'un niveau, c'est 50 à 90 nombres : sans intérêt)                                                                                                                 |
| Courbe de poids de départ | `[(12, 3), (17, 4), (30, 4)]`                                                                                                                                                      |
| **Niveau repère**         | 18                                                                                                                                                                                 |

### La valeur (tirée avec l'offre, affichée sur la carte)

- **Objectifs possibles**, au moment du tirage :

| Source                       | Poids | Exemple (niveau 18, graine 42) |
| ---------------------------- | ----- | ------------------------------ |
| Cible du niveau en cours     | 3     | 622                            |
| Cible du niveau suivant      | 2     | 743 (niveau 19)                |
| Cible du niveau d'après      | 1     | 937 (niveau 20)                |
| Terme d'amélioration demandé | 2     | 216 (Extracteur), en tout      |

- **Exclus** : une valeur déjà extractible (≤ valeur max, elle ne servirait à rien) ; la valeur d'un filon en main ou posé et encore actif (pas deux filons pour la même cible). Le poids « amélioration » se partage entre les termes des fenêtres ouvertes des pistes débloquées et non terminées.
- **Quantité** : 15 % (`share`) de la quantité **du niveau visé** (du niveau en cours pour une amélioration), arrondie à la dizaine. Débit = quantité / durée.
- **Si l'objectif disparaît avant la pose** (niveau passé, amélioration achetée) : le filon reste en main, garde sa valeur et sa quantité ; l'indication de l'outil dit « n'est plus demandé ». C'est le prix de l'attente. Il peut encore servir de brique.

## 3. Bâtiment

| Champ                | Valeur                                                                                                                                                                                                                                                                                                                                                                                                                             |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Règle                | Pas d'opération. Un bâtiment 3×3 qui **extrait lui-même** (pas d'extracteur à poser) : il sort sa valeur à son débit propre sur ses sorties, comme un extracteur (toutes les faces). Le minuteur part à la pose et suit le temps de jeu (pause et rattrapage compris).                                                                                                                                                             |
| Fin                  | À 0 : le filon s'efface (effet éponge de la démolition), les nombres déjà sur les tapis continuent. Toast : « Filon de 622 épuisé ». Les 10 dernières secondes, sa craie passe au rouge.                                                                                                                                                                                                                                           |
| Pose                 | Sur toute zone libre 3×3, **y compris près du Hub** (le bonus est borné par la quantité, pas par la distance). Pas sur un gisement ni un obstacle.                                                                                                                                                                                                                                                                                 |
| Manipulation         | **Ne se déplace pas** (comme un extracteur, il reste où il a été posé). **Démolir = perdu**, sans boîte de confirmation (le jeu n'en a pas) : l'info-bulle le dit. La pose ne s'annule pas (sinon : poser puis annuler mettrait le sablier en pause), et une annulation ne fait jamais revenir un filon démoli. Pas de copier, et un couper le laisse en place.                                                                    |
| Empreinte et ports   | 3×3, non pivotable, sorties sur toutes les faces (comme l'extracteur).                                                                                                                                                                                                                                                                                                                                                             |
| Piste d'amélioration | aucune (débit propre, indépendant des améliorations de l'extracteur)                                                                                                                                                                                                                                                                                                                                                               |
| Vitesse              | quantité / 120 s. Repères : niveau 18, 4,7/s (1 tapis) ; niveau 22, 8,4/s (2 tapis à partir d'ici) ; niveau 30, 12,7/s ; niveau 40, 14,8/s.                                                                                                                                                                                                                                                                                        |
| Dessin               | Un **extracteur posé sur son gisement**, en **craie dorée** (carré esquissé, hachures, encoches de sortie), nombre en blanc (#127). Minuteur : voir §3.1. En main : un bouton par filon dans la barre de construction (« Filon 622 »). Détails (survol ou clic, comme les autres bâtiments) : valeur, **temps restant** et « Démoli, il ne revient pas », rien de plus (ni objectif, ni sorties reliées, ni nombres sortis, #128). |

### 3.1 Minuteur sur le tableau (3 variantes)

| Variante                     | Idée                                                                              | Pour                                      | Contre                                         |
| ---------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------- | ---------------------------------------------- |
| **A. Anneau qui s'efface** ✔ | Un trait de craie autour du filon, effacé dans le sens des aiguilles d'une montre | lisible de loin, même dézoomé ; « craie » | un trait de plus autour du bâtiment            |
| B. Sablier + chrono          | Petit sablier qui se vide à côté du chrono                                        | métaphore évidente                        | illisible dézoomé ; nombre poussé vers le haut |
| C. Craie qui pâlit           | Le filon entier s'estompe avec le temps                                           | très discret                              | on ne sait pas combien il reste                |

Premier choix de l'auteur : **A, sans chrono sur le tableau** (seul l'anneau qui s'efface). Le chrono est dans les détails du filon. Rien dans le HUD.

Révision (#127) : le filon se dessine désormais comme un extracteur doré, et l'anneau arrondi ne collait plus à ce carré esquissé. Après des essais (cadre carré, sablier de hachures, horloge, cinq effritements), choix de l'auteur : **C, la craie qui pâlit**. Le carré s'estompe jusqu'à presque disparaître (opacité de 1 à 0,08), **le nombre reste net** jusqu'au bout, et tout passe en craie rouge les 10 dernières secondes.

### 3.2 Repères ailleurs

- **Panneau Niveaux** : rien (choix de l'auteur : ça l'alourdirait pour rien).
- **Carte d'offre, recto** : le gisement doré avec sa valeur et un ruban avec l'objectif (« Objectif du niveau 18 », « Amélioration Extracteur »). Ni sablier, ni durée, ni quantité.
- **Carte d'offre, verso** (issue 170) : une phrase, « Génère des **622** (objectif du niveau 18) pendant **2 minutes**. » ou « … (objectif de l'amélioration Extracteur) … ». Le nombre et la durée sont en gras.

## 4. Éditions

Aucune (choix de l'auteur, pour simplifier) : pas d'édition d'origine, et les cartes Édition ne s'appliquent pas sur un filon.

## 5. Boutons du régleur et bornes

| Bouton                             | Valeur de départ | Borne basse | Borne haute |
| ---------------------------------- | ---------------- | ----------- | ----------- |
| Facteur de poids, `ephemeral-vein` | 1                | 0,2         | 3           |
| Part d'un niveau (`share`)         | 0,15             | 0,08        | 0,25        |

La durée (120 s), le maximum en main (2), les poids des sources et le niveau minimum sont des constantes (`EPHEMERAL_VEIN`, à côté de `BEACON`), réglées à la main après la partie de test :

```ts
export const EPHEMERAL_VEIN = {
  /** Secondes de jeu entre la pose et l'effacement. */
  seconds: 120,
  /** Nombres extraits en tout : part de la quantité du niveau visé (bouton du régleur). */
  share: 0.15,
  /** Filons non posés tenus au plus : au-delà, la carte n'est plus proposée. */
  maxHeld: 2,
  /** Poids des objectifs possibles quand la carte est tirée. */
  sources: { current: 3, next: 2, afterNext: 1, upgrade: 2 },
  /** Dernières secondes en craie rouge. */
  warnSeconds: 10,
} as const;
```

## 6. Critères particuliers

- **Modèle** : un filon pris au niveau `n` pour l'objectif du niveau `m` retire `share × quantité(m)` items au niveau `m` (gain de temps `share × temps(m)`). Pour une amélioration : non modélisé (le modèle suit un calendrier d'améliorations fixe), donc compté comme un filon du niveau en cours. Hypothèse : la stratégie `object` le pose dès que son objectif est en cours.
- **Critère 2 (pas inutile)** : à adapter. `once` ne prend qu'un filon : il aide un seul niveau, donc échouerait par construction (« sous 1 sur un tiers des niveaux suivants »). Proposition : le juger avec `object` (indice sous 1 sur au moins un tiers des niveaux à partir du 12).
- **Critère 4 (pas envahissant)** : s'applique (carte illimitée), seuil standard 40 %.
- **Ordre de grandeur attendu** (à confirmer au simulateur) : environ un filon par niveau à partir du 17 (3 paliers, carte dans environ une offre sur trois), soit 15 % d'un niveau : indice ≈ 0,85 avec `object`. Loin du seuil « indispensable » (0,5).

## 7. Historique des simulations

| Date       | Commande                                                                                | Verdict (1 / 2 / 3 / 4)             | Valeurs                                  | Remarque                                                                                                     |
| ---------- | --------------------------------------------------------------------------------------- | ----------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 2026-12-01 | `npm run sim -- --object ephemeral-vein`                                                | ✓ 100 % / ✓ 41 % / ✓ 100 % / ✓ 16 % | `weightScale` 1, `share` 0,15            | 1re offre au niveau 14 (médiane) ; indice médian 1,00 (p10 0,85) en prenant chaque filon : un bonus ponctuel |
| 2026-12-01 | `npm run tune -- ephemeral-vein`                                                        | réglage et contrôle ✓               | `weightScale` 1 → 1, `share` 0,15 → 0,15 | rien à changer ; aucune régression sur les 14 objets                                                         |
| 2026-12-01 | `npm run sim -- --object ephemeral-vein` (après fusion de `main` : Brûleur, Totaliseur) | ✓ 100 % / ✓ 35 % / ✓ 95 % / ✓ 13 %  | inchangées                               | critère 2 plus proche du seuil (33 %) : le catalogue grandit, à surveiller                                   |

### Révision de l'issue 189 (2026-12-26) : débit d'un extracteur normal

Part d'un niveau donnée par un filon en 2 minutes (toutes les sorties reliées, améliorations du modèle) :

| Niveau | Sans la PR 188 | Avec la PR 188 | Avant (quantité fixe) |
| ------ | -------------- | -------------- | --------------------- |
| 12     | 500 %          | 120 %          | 15 %                  |
| 14     | 504 %          | 120 %          | 15 %                  |
| 16     | 224 %          | 48 %           | 15 %                  |
| 18     | 230 %          | 40 %           | 15 %                  |
| 20     | 165 %          | 29 %           | 15 %                  |
| 30     | 122 %          | 20 %           | 15 %                  |
| 40     | 107 %          | 18 %           | 15 %                  |

- **Sans la PR 188**, un seul filon finit un niveau : `simCost.test.ts` échoue (un niveau prend 0 s). Il faut donc fusionner la 188 d'abord.
- **Critère 2** : le débit ne le change pas (18 %), car il compte les niveaux aidés, pas de combien. Seule la fréquence de la carte le change.
- **Réglage à l'étude**, avec la PR 188 : poids × 2,5 (critère 2 à 36 %) et niveau minimum 16, car aux niveaux 12 à 15 un filon finit encore le niveau seul.

## 8. Décisions

- 2026-12-01, proposition (à valider) :
  - **Bonus fixé en quantité** (15 % du niveau visé, en 2 min) plutôt qu'un extracteur ordinaire à durée limitée : le débit d'un extracteur grimpe à 70-100/s ; à durée égale, le bonus irait de rien (niveau 12) à un niveau entier (niveau 20). Avec une quantité fixe, le bonus reste le même à toute la partie et la pose près du Hub ne déséquilibre rien.
  - **Cibles des 2 niveaux suivants dans le tirage** : c'est ce qui donne du sens à « pas obligé de le poser tout de suite ». La carte du filon annonce la cible visée (le panneau Niveaux, qui les listait, a été retiré).
  - **2 en main au plus, valeurs toutes différentes** : on ne stocke pas cinq filons pour écraser un niveau.
  - **Durée 2 min** : plus courte que l'écart entre deux récompenses (3 à 4 min), donc rarement deux filons actifs en même temps ; assez longue pour brancher un tapis après la pose.
- 2026-12-01, retours de l'auteur sur le plan (« ok » avec ces changements) :
  - minuteur **A sans chrono** sur le tableau ; le chrono va dans les détails du filon (survol ou clic, comme les autres bâtiments) ; rien dans le HUD ;
  - **rien dans le panneau Prochains niveaux** ;
  - **pas d'édition** (ni d'origine, ni appliquée) ;
  - **carte allégée** : recto sans sablier, sans durée ni quantité ; verso réduit au titre, à l'objectif (jaune), à la durée (vert) et à une phrase de règle ;
  - le maximum de 2 ne compte que les filons **en main** : on peut se voir proposer un filon alors que 2 sont posés (démolir ne rend rien).

- 2026-12-01, implémentation :
  - **pas de déplacement** (il reste où il est posé) : plus simple, et sa vie est courte ;
  - **sol nu** pour la pose (ni tapis, ni pont, ni gisement) : la pose est hors du journal d'annulation, rien n'est remplacé dessous ; une annulation ne remet jamais rien sous un filon ;
  - **pas de boîte de confirmation** à la démolition (le jeu n'en a pas) : l'info-bulle dit « Démoli, il ne revient pas » ;
  - **critère 2 sur la partie `object`** (`USEFUL_ON_OBJECT_RUN`), comme proposé au §6 ;
  - **un bouton par filon en main** (`vein-0`, `vein-1`), sans touche ; après une pose, l'outil passe au filon suivant s'il y en a un.

## 9. Retours de parties de test

- Partie de test proposée : `?debug=1`, puis `__chalkflow.setLevel(18)` et `__chalkflow.forceOffer(['ephemeral-vein'])` (ou `__chalkflow.grant('ephemeral-vein')`), poser le filon près du Hub et le relier ; `__chalkflow.veins()` liste les filons.
