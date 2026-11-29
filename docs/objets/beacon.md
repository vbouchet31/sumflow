# Balise (`beacon`)

> **État** : proposé
> Proposition de l'auteur (2026-11-29), reprise de la PR 31 (proposition 09) : une balise brûle des nombres pour accélérer les opérateurs et les extracteurs autour d'elle. Changements demandés : elle brûle un nombre **que rien d'autre ne demande** (ni objectif du Hub, ni amélioration) ; zone **ronde** (une case touchée, même en partie, compte) ; les éditions augmentent l'accélération (brillante +75 %, légendaire +100 %) ; nouvelle interface dans la DA « tableau noir » (celle de la PR 31 est écartée).

## 1. Idée et effet

- **En une phrase** : une balise 2×2 qui brûle **son** nombre (affiché dessus, choisi pour n'être demandé par rien d'autre) ; tant qu'elle a du combustible, les opérateurs et les extracteurs qui touchent son cercle (rayon 5 cases) vont 50 % plus vite.
- **Pourquoi il rend les parties différentes** : un vrai arbitrage. Il faut monter **une petite ligne dédiée** à un nombre qui ne sert à rien d'autre, pour accélérer tout un îlot. On regroupe ses modules autour de la balise, et le placement compte.
- **Exemples** :
  - Niveau 18, cible 727, un module de 6 opérateurs fait 2,4 items/s. La balise 1 brûle des 112 (0,5 par seconde). Avec la balise au milieu du module : 3,6 items/s (+50 %), pour le prix d'une ligne 8 × 14 = 112 (deux extracteurs, un multiplicateur).
  - La même balise en édition légendaire : ×2, donc 4,8 items/s. Une carte Édition légendaire posée sur la balise vaut ici bien plus que sur un seul opérateur.
  - Deux balises dont les cercles se chevauchent : un bâtiment dans les deux prend la meilleure (pas de cumul).

## 2. Carte

| Champ                     | Valeur                                                                                                                                                                                 |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Genre                     | nouveau genre `beacon` (`effect.kind`), à part comme `teleporter` : une carte = une balise numérotée, avec son nombre. Édition d'origine tirée comme un bâtiment spécial (85 / 10 / 5) |
| Filet de sécurité         | `pity: 6`                                                                                                                                                                              |
| Exemplaires par carte     | 1 balise                                                                                                                                                                               |
| Carte unique (`maxPicks`) | non : `maxPicks: 3`. Chaque prise donne la balise suivante (1, 2, 3), avec son propre nombre                                                                                           |
| Prérequis                 | − débloqué (niveau 13 du fil rouge)                                                                                                                                                    |
| Niveau minimum            | 14                                                                                                                                                                                     |
| Courbe de poids de départ | `[(14, 3), (18, 5), (30, 5), (40, 4)]`                                                                                                                                                 |
| **Niveau repère**         | 20                                                                                                                                                                                     |

### Le nombre brûlé (combustible)

- **Tiré quand la carte est tirée** (graine de l'offre), donc **affiché sur la carte** : le joueur voit « brûle des 112 » avant de choisir.
- **Fixe pour toute la partie** : la balise k brûle toujours son nombre Fₖ. Démolir et reposer la balise k garde Fₖ. On pose toujours la plus petite balise libre (comme les paires de téléporteurs).
- **Plage** : `[max(30, 0,15 × T), 0,35 × T]`, T étant la cible du niveau en cours au moment du tirage. Niveau 14 (T ≈ 324) : 49 à 113. Niveau 20 (T ≈ 928) : 139 à 325.
- **Exclus** (« rien d'autre ne le demande ») :
  - toutes les cibles de niveau de la partie (passées, en cours et générées à l'avance) ; les cibles suivantes sont toujours plus grandes que la cible en cours, donc hors plage ;
  - **tous** les termes de **toutes** les suites d'amélioration de la graine (les 7 pistes, termes au-delà de t10 compris, jusqu'au haut de la plage) ;
  - les nombres des autres balises ;
  - si la plage est vide après exclusion (cas théorique) : on l'élargit vers le haut par pas de 10 %.
- Un nombre brûlé ne compte pour rien d'autre (ni Hub, ni amélioration), par construction.

## 3. Bâtiment

| Champ                | Valeur                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Règle                | Pas d'opération du registre. Accepte **seulement** son nombre Fₖ ; un autre nombre reste bloqué sur son tapis, sans repère particulier (comme partout ailleurs). Chaque item accepté ajoute `burnSeconds` (2 s) de réserve, plafonnée à `reserveItems` × 2 s (4 items, 8 s). La réserve n'est **pas affichée** (comme le tampon des opérateurs) ; on ne montre que allumée / éteinte.                                                                                                                                                                                                                                                                                                                                                                                                           |
| Zone                 | Cercle de rayon `radius` (5 cases) centré au milieu de la balise. Une case compte si **une partie** de la case est dans le cercle (distance du centre au point le plus proche de la case < rayon) : 88 cases, la balise comprise. Un bâtiment est accéléré si **au moins une** de ses cases compte.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Bâtiments accélérés  | Opérateurs (+, ×, −, ÷, ^), Concaténateur, extracteurs. Pas le Trieur, ni le stockage, ni les tapis, ponts, téléporteurs, Hub et satellites.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Effet                | Opérateurs : ops/s × `boost`. Extracteurs : débit × `boost`. Appliqué **après** le plafond des améliorations et **en plus** de l'édition du bâtiment (Additionneur brillant sous balise légendaire : × 1,25 × 2). Plusieurs balises : la **meilleure** seulement (pas de cumul).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Cas limites          | Balise sans combustible : aucun effet, la zone ne s'affiche qu'à la sélection. Rattrapage hors onglet : la réserve se vide normalement tick par tick. Le débit réel reste limité par les tapis.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Empreinte et ports   | **2×2**, non pivotable, 4 cases `any` en entrée sur les 8 faces extérieures (comme le satellite).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Manipulation         | Se pose, se démolit, se déplace comme un bâtiment ordinaire ; pas de copier (nombre limité). Cartes Édition applicables.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Piste d'amélioration | aucune                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Vitesse              | sans objet (consommation 0,5 item/s quand elle brûle en continu)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Dessin               | **Pulsar à la craie** (`docs/objets/beacon-visuels.html`, v2) : un disque au centre avec le nombre ; allumée, trois cercles en partent et grossissent jusqu'au bord, en continu ; éteinte, disque gris, aucune onde. Craie des ondes selon l'édition (jaune, nacrée, dorée), plus le cadre d'édition habituel. Pastille de numéro (1 à 3). **Zone** : toutes les 3 s, une grande onde légère part de la balise et s'efface au rayon 5 ; en pose et à la sélection, cercle au compas et cases hachurées. **Bâtiment accéléré** : un « écho » (mini pulsar) en bas à gauche, de la craie de la balise qui l'accélère, et un éclair quand l'onde passe. Détail des multiplicateurs dans l'info-bulle. « Mouvement réduit » : ondes figées, pas d'onde de zone ni d'éclair, l'écho reste. Touche L. |

## 4. Éditions

| Édition    | Effet propre (remplace l'effet commun des opérateurs) |
| ---------- | ----------------------------------------------------- |
| Base       | accélération × 1,5                                    |
| Brillante  | accélération × 1,75                                   |
| Légendaire | accélération × 2                                      |

Le rayon et la consommation ne changent pas avec l'édition.

## 5. Boutons du régleur et bornes

| Bouton                         | Valeur de départ | Borne basse | Borne haute |
| ------------------------------ | ---------------- | ----------- | ----------- |
| Facteur de poids, `beacon`     | 1                | 0,2         | 3           |
| Accélération de base (`boost`) | 1,5              | 1,25        | 2           |

Les éditions gardent leur écart (+0,25, +0,5) au-dessus de `boost`. Le rayon (5), la combustion (2 s par item) et la réserve (4 items) sont des constantes de `BEACON`, réglées à la main après la partie de test.

## 6. Critères particuliers

- **Modélisé, de façon approchée** (pas dans `UNMODELED`) : le modèle n'a pas d'usine, donc on suppose qu'une balise couvre une part fixe de la capacité générique `G` (`COST.beacon.share` = 0,25 par balise, plafond 0,6 pour 3 balises, sans cumul). Gain : `G × (1 + part × (boost_édition − 1))`. Coût : la capacité qu'il faut pour fabriquer 0,5 item/s de Fₖ, retirée de `G`. Les critères 1 et 2 ont donc un sens.
- Critère 3 (visible avant le niveau 20) normal ; critère 4 « n/a » (carte à `maxPicks`).
- Limite assumée : le modèle ne voit pas le placement (une balise mal placée ne sert à rien). La partie de test tranche.

## 7. Historique des simulations

| Date | Commande | Verdict (1 / 2 / 3 / 4) | Valeurs | Remarque |
| ---- | -------- | ----------------------- | ------- | -------- |

## 8. Décisions

- 2026-11-29, retours de l'auteur sur l'interface : pas de jauge de réserve ni de ✗ sur une entrée refusée (trop chargé, peu utile) ; dessin en pulsar ; repère des bâtiments accélérés compatible avec leurs éditions (les effets se multiplient) ; deux balises ne se cumulent pas (confirmé).
- 2026-11-29, proposition :
  - **3 balises au maximum, une par carte**, plutôt qu'un déblocage illimité : sans limite, les cercles finiraient par couvrir toute l'usine et la balise deviendrait un passif +50 % obligatoire. Avec 3, il faut choisir ses îlots.
  - **Un nombre propre à chaque balise, affiché sur la carte**, plutôt qu'un nombre commun : chaque balise est un petit objectif lisible, et on juge son coût avant de la prendre.
  - **Déblocage au niveau 14** : avant, les modules sont trop petits (3 à 4 opérateurs) et une ligne dédiée coûte plus qu'elle ne rapporte ; après le −, les îlots denses apparaissent, et dès le 16 il y a 3 paliers par niveau pour que les 3 balises arrivent.

## 9. Retours de parties de test

-
