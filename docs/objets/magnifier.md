# Loupe (`magnifier`)

> **État** : codé
> Issue 151. Retrouver un gisement d'une valeur donnée quand la carte devient trop grande pour le chercher à l'œil (pistes A et C retenues).

## 1. Idée et effet

- **En une phrase** : un bouton loupe en haut à droite ouvre une pastille où l'on saisit une valeur ; la vue part au gisement de cette valeur le plus proche du Hub, ‹ › passe au suivant, et tant que la pastille est ouverte ces gisements restent cerclés et lisibles même dézoomé.
- **Pourquoi il rend les parties différentes** : à partir de 13 à 15, les nouveaux gisements sont plus loin que ce qu'un écran montre au zoom où les valeurs restent écrites (0,12). Sans loupe, on balaie la carte à l'aveugle ; avec, on choisit entre plusieurs emplacements et on planifie les avant-postes.
- **Exemples** :
  - niveau 28, le 19 vient d'être débloqué : aucun 19 avant 374 tuiles (un seul garanti, entre 326 et 432). Sans loupe : plusieurs minutes de balayage. Avec : saisir 19, la vue y est ; ‹ › montre les 2e, 3e plus proches ;
  - dézoomé à 0,05 pour choisir un emplacement de satellite : les 19 restent cerclés en jaune avec leur valeur, les autres gisements sont des carrés sans texte comme aujourd'hui.

## 2. Carte

| Champ                     | Valeur                                                                 |
| ------------------------- | ---------------------------------------------------------------------- |
| Genre                     | `feature` tirable (`drawable: true`), effet `{ feature: 'magnifier' }` |
| Filet de sécurité         | `pity: 5`                                                              |
| Carte unique (`maxPicks`) | oui (1)                                                                |
| Prérequis                 | aucun                                                                  |
| Niveau minimum            | 20                                                                     |
| Courbe de poids de départ | `flat(4)`                                                              |
| **Niveau repère**         | 25                                                                     |

**Pourquoi le niveau 20** (règles de `MAPGEN` et `LOD`) :

- au zoom 0,12 (dernier zoom où les valeurs sont écrites), un écran 1920 × 1080 couvre environ 500 × 280 tuiles, soit 140 à 250 tuiles autour du Hub ;
- un gisement aléatoire de `v` n'existe qu'à partir de `(v - 2) × 22` tuiles : 11 à 198, 13 à 242, 15 à 286, 18 à 352, 19 à 374 ;
- le 13 se débloque à la fin du niveau 19 : c'est la première valeur toujours hors d'un écran lisible. Avant, la loupe ne sert presque à rien ;
- dès le niveau 17, chaque niveau a 3 offres : avec `flat(4)` et `pity: 5`, la carte est vue au plus tard vers le niveau 22, avant le 15 (niveau 23).

## 3. Bâtiment (si l'objet en est un)

Sans objet : la carte débloque une interface.

**Interface** :

- **Bouton** `⌕` dans la barre du haut, entre ∑ et ⇧ (replié dans « ⋯ » sur écran étroit), touche `L`. Absent tant que la carte n'est pas prise.
- **Pastille** (même gabarit que celle des sources, en bas au centre) : champ de valeur, `‹`, `›`, `✕`. Pas de distance ni de compteur. Le champ s'ouvre sur la dernière valeur cherchée, sinon sur `maxExtraction`. Une seule pastille à la fois : la Loupe ferme celle des sources, et inversement.
- **Recherche** : gisements de la valeur exacte, triés par distance au Hub (égalité : `y` puis `x`). Entrée ou `›` va au suivant, `‹` au précédent, en boucle. La vue se centre sans changer le zoom, sauf s'il est au-dessus de 0,6 (ramené à 0,6 pour voir les alentours). Le gisement visé garde un cadre jaune (même marque que les sources).
- **Portée** : anneau de `(v - 2) × 22` à `(v - 2) × 22 + 400` tuiles, plus les gisements garantis dans cette limite. Les chunks sont générés à la demande : environ 10 ms pour un 19 ou un 34, 0,4 s pour un 999.
- **Surlignage** : tant que la pastille est ouverte, les gisements de la valeur cherchée ont un cercle jaune à tous les zooms, et leur valeur dans une étiquette sous le zoom 0,12 ; les autres ne changent pas.
- **Valeurs** : de 1 à 999, sauf 10 (refusé avec le message « Le 10 n'existe pas sur la carte »). Une valeur non débloquée se cherche aussi (pour préparer).
- `Échap` ferme la pastille et le surlignage.

## 4. Éditions

Sans objet.

## 5. Boutons du régleur et bornes

| Bouton                       | Valeur de départ | Borne basse | Borne haute |
| ---------------------------- | ---------------- | ----------- | ----------- |
| Facteur de poids de la carte | 1                | 0,2         | 3           |

## 6. Critères particuliers

- Critère 2 (pas inutile) : « n/a ». Une aide de navigation, que le modèle de coût ne voit pas (ajout à `UNMODELED`).
- Critère 4 : ne s'applique pas (`maxPicks: 1`).
- Critères 1 et 3 : standard, repère au niveau 25.

## 7. Historique des simulations

| Date       | Commande                                                                      | Verdict (1 / 2 / 3) | Valeurs            | Remarque                                                                                                                                               |
| ---------- | ----------------------------------------------------------------------------- | ------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-12-22 | `npm run sim -- --object magnifier`, puis `npm run sim` avec et sans la carte | ✓ / n/a / ✓         | facteur de poids 1 | Première offre au niveau 22 (médiane), vue avant le niveau 25 dans 100 % des parties. Verdicts des autres objets inchangés. Aucun réglage à appliquer. |

## 8. Décisions

- Pistes A (recherche) et C (surlignage dézoomé) fusionnées en une seule pastille : la valeur saisie sert aux deux. Pas de curseur « ≥ seuil » séparé (demande de l'auteur : rester simple).
- Pas de distance affichée (demande de l'auteur).
- Débloquée par une carte d'offre de palier, comme ∑, Sources et Marqueurs.

## 9. Retours de parties de test

-
