# Filon éphémère (`ephemeral-vein`)

> **État** : proposé
> Proposition de l'auteur (2026-12-01), en réponse à la PR 35 (filons riches ×2, jugés peu utiles : on est rarement limité par la vitesse des filons). À la place : une carte d'offre qui donne **un filon d'une valeur précise**, choisie au moment de l'offre selon les objectifs ; **durée limitée**, le minuteur part **à la pose** ; on n'est pas obligé de le poser tout de suite ; la carte peut revenir plusieurs fois avec d'autres valeurs. Maquettes et captures : `docs/objets/ephemeral-vein/`.

## 1. Idée et effet

- **En une phrase** : un filon doré qui donne directement un nombre demandé (la cible d'un niveau, ou un terme d'amélioration), à poser où l'on veut, et qui s'efface 2 minutes après la pose.
- **Pourquoi il rend les parties différentes** :
  - un **choix de moment** : le poser maintenant, ou le garder pour le niveau 19 dont on voit déjà la cible dans le panneau Niveaux ;
  - un **choix de place** : pas de gisement imposé, on le pose au bout d'une ligne déjà prête, ou au bord du Hub ;
  - un **petit défi de débit** : à partir du niveau 22, il sort plus vite qu'un tapis ; il faut deux sorties pour tout récupérer.
- **Pourquoi pas un extracteur normal** : un extracteur sort déjà 72 nombres/s au niveau 18 (capacité × vitesse du tapis). Un filon de la cible à ce débit finirait le niveau (3 750) en moins d'une minute. Le filon a donc **son propre débit**, calculé pour un bonus fixe.
- **Exemples** (graine 42) :
  - Niveau 18, cible 622, quantité 3 750. Le filon de 622 donne **≈ 560 nombres en 2 min** (4,7/s, un tapis suffit), soit 15 % du niveau : environ **1,5 min** de gagnée sur un niveau d'environ 10 min.
  - Même offre, la carte tombe sur **743, cible du niveau 19**. On la garde : au niveau 19 elle donne ≈ 680 nombres (15 % de 4 500).
  - Niveau 26 (quantité 8 630) : ≈ 1 290 nombres en 2 min, soit 10,8/s pour des tapis à 8,2/s. Avec une seule sortie, on n'en récupère que ≈ 980.

## 2. Carte

| Champ                     | Valeur                                                                                                                                 |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Genre                     | nouveau genre `vein` (`effect.kind`), à part comme `beacon` : une carte = un filon, avec sa valeur et son objectif, tirés avec l'offre |
| Filet de sécurité         | aucun (`pity` absent) : un bonus ponctuel, pas un objet qu'il faut voir                                                                |
| Exemplaires par carte     | 1 filon                                                                                                                                |
| Carte unique (`maxPicks`) | non (illimitée) ; **2 filons en main au plus** (`maxHeld`) : la carte n'est plus proposée tant qu'on en tient 2 non posés              |
| Prérequis                 | aucun (hors niveau minimum)                                                                                                            |
| Niveau minimum            | 12 (avant, 15 % d'un niveau, c'est 50 à 90 nombres : sans intérêt)                                                                     |
| Courbe de poids de départ | `[(12, 3), (17, 4), (30, 4)]`                                                                                                          |
| **Niveau repère**         | 18                                                                                                                                     |

### La valeur (tirée avec l'offre, affichée sur la carte)

- **Objectifs possibles**, au moment du tirage :

| Source                       | Poids | Exemple (niveau 18, graine 42) |
| ---------------------------- | ----- | ------------------------------ |
| Cible du niveau en cours     | 3     | 622                            |
| Cible du niveau suivant      | 2     | 743 (niveau 19)                |
| Cible du niveau d'après      | 1     | 937 (niveau 20)                |
| Terme d'amélioration demandé | 2     | 216 (Extracteur), en tout      |

- **Exclus** : une valeur déjà extractible (≤ valeur max, elle ne servirait à rien) ; la valeur d'un filon déjà en main ou posé (pas deux filons pour la même cible). Le poids « amélioration » se partage entre les termes des fenêtres ouvertes des pistes débloquées et non terminées.
- **Quantité** : 15 % (`share`) de la quantité **du niveau visé** (du niveau en cours pour une amélioration), arrondie à la dizaine. Débit = quantité / durée.
- **Si l'objectif disparaît avant la pose** (niveau passé, amélioration achetée) : le filon reste en main, garde sa valeur et sa quantité ; la carte et l'info-bulle disent « n'est plus demandé ». C'est le prix de l'attente. Il peut encore servir de brique.

## 3. Bâtiment

| Champ                | Valeur                                                                                                                                                                                                                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Règle                | Pas d'opération. Un bâtiment 3×3 qui **extrait lui-même** (pas d'extracteur à poser) : il sort sa valeur à son débit propre sur ses sorties, comme un extracteur (toutes les faces). Le minuteur part à la pose et suit le temps de jeu (pause et rattrapage compris).                           |
| Fin                  | À 0 : le filon s'efface (effet éponge de la démolition), les nombres déjà sur les tapis continuent. Toast : « Filon de 622 épuisé : 541 nombres livrés ». Les 10 dernières secondes, la craie passe au rouge.                                                                                    |
| Pose                 | Sur toute zone libre 3×3, **y compris près du Hub** (le bonus est borné par la quantité, pas par la distance). Pas sur un gisement ni un obstacle.                                                                                                                                               |
| Manipulation         | Se déplace (le minuteur continue). **Démolir = perdu** (avec confirmation). La pose ne s'annule pas (sinon : poser puis annuler mettrait le sablier en pause). Pas de copier.                                                                                                                    |
| Empreinte et ports   | 3×3, non pivotable, sorties sur toutes les faces (comme l'extracteur).                                                                                                                                                                                                                           |
| Piste d'amélioration | aucune (débit propre, indépendant des améliorations de l'extracteur)                                                                                                                                                                                                                             |
| Vitesse              | quantité / 120 s. Repères : niveau 18, 4,7/s (1 tapis) ; niveau 22, 8,4/s (2 tapis à partir d'ici) ; niveau 30, 12,7/s ; niveau 40, 14,8/s.                                                                                                                                                      |
| Dessin               | Le gisement habituel, en **craie dorée** (`#f2c65a`) avec un lavis doré et 3 étincelles, nombre en crème. Minuteur : voir §3.1. En main : un bouton par filon dans la barre de construction (« Filon 622 », pastille « niv. 18 »). Info-bulle : valeur, objectif, temps restant, nombres livrés. |

### 3.1 Minuteur sur le tableau (3 variantes, capture `06-minuteurs`)

| Variante                     | Idée                                                                                              | Pour                                      | Contre                                         |
| ---------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------- | ---------------------------------------------- |
| **A. Anneau qui s'efface** ✔ | Un trait de craie autour du filon, effacé dans le sens des aiguilles d'une montre, plus le chrono | lisible de loin, même dézoomé ; « craie » | un trait de plus autour du bâtiment            |
| B. Sablier + chrono          | Petit sablier qui se vide à côté du chrono                                                        | métaphore évidente                        | illisible dézoomé ; nombre poussé vers le haut |
| C. Craie qui pâlit           | Le filon entier s'estompe avec le temps                                                           | très discret                              | on ne sait pas combien il reste                |

Recommandation : **A**, et le chrono seul dans le HUD (« Filon 622 : 1:26 · 168 livrés »).

### 3.2 Repères ailleurs

- **Panneau Niveaux** : « ✦ filon en main » à côté de la cible d'un niveau à venir ; « ✦ filon posé, 1:26 » sur le niveau en cours.
- **Carte d'offre** : le gisement doré, un sablier, « 2 min · ≈ 560 nombres » et un ruban avec l'objectif (« Cible du niveau 18 », « Amélioration Extracteur »). Au dos : quantité, débit, « Aucun extracteur à poser », règle de pose.
- **Sous-titre de l'écran de choix** : « Tu gardes ce choix pour toute la partie » devient faux pour cette carte. Ajouter « (le filon, lui, s'efface 2 min après sa pose) » au dos, ou adapter le sous-titre quand l'offre contient un filon.

## 4. Éditions

| Édition    | Effet propre                               |
| ---------- | ------------------------------------------ |
| Base       | quantité × 1                               |
| Brillante  | quantité × 1,25 (même durée, débit × 1,25) |
| Légendaire | quantité × 1,5 (même durée, débit × 1,5)   |

Édition d'origine tirée comme un bâtiment spécial (85 / 10 / 5), mêmes multiplicateurs que l'extracteur. Les cartes Édition **ne s'appliquent pas** sur un filon (il disparaît : la carte serait perdue ou rendue sans raison).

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

| Date | Commande | Verdict (1 / 2 / 3 / 4) | Valeurs | Remarque |
| ---- | -------- | ----------------------- | ------- | -------- |

## 8. Décisions

- 2026-12-01, proposition (à valider) :
  - **Bonus fixé en quantité** (15 % du niveau visé, en 2 min) plutôt qu'un extracteur ordinaire à durée limitée : le débit d'un extracteur grimpe à 70-100/s ; à durée égale, le bonus irait de rien (niveau 12) à un niveau entier (niveau 20). Avec une quantité fixe, le bonus reste le même à toute la partie et la pose près du Hub ne déséquilibre rien.
  - **Cibles des 2 niveaux suivants dans le tirage** : c'est ce qui donne du sens à « pas obligé de le poser tout de suite ». Les cibles sont déjà visibles dans le panneau Niveaux.
  - **2 en main au plus, valeurs toutes différentes** : on ne stocke pas cinq filons pour écraser un niveau.
  - **Durée 2 min** : plus courte que l'écart entre deux récompenses (3 à 4 min), donc rarement deux filons actifs en même temps ; assez longue pour brancher un tapis après la pose.

## 9. Retours de parties de test

-
