# Réducteur (`reducer`)

> **État** : codé (réglage : le régleur garde les valeurs de départ ; partie de test à faire)
> Proposition de l'auteur (PR 15, « Atelier des chiffres ») : un opérateur à une seule entrée qui additionne les chiffres. Second opérateur unaire, après l'Inverseur ([`reverse.md`](reverse.md)). L'auteur a laissé à l'agent le choix du déblocage, de la rareté et de la quantité (2026-11-30).

## 1. Idée et effet

- **En une phrase** : un opérateur à une entrée qui écrit la somme des chiffres de A (27 → 9, 1 234 → 10, 99 → 18, −34 → −7).
- **Pourquoi il rend les parties différentes** : il « compresse » un grand nombre en un petit. Une sortie qui ne sert plus (un surplus, un quotient de trop, le ✗ d'un Trieur) peut redevenir une valeur utile au lieu de finir au Hub.
- **Exemples** :
  - 3 ^ 3 = 27, puis Σ donne 9 depuis un seul extracteur de 3 (capture ci-dessous).
  - Niveau 18 : une ligne qui fabrique 594 (6 × 99) en trop ; Σ 594 = 18, que l'on peut multiplier ou additionner ailleurs.
  - Sans effet : un nombre à un chiffre (7 → 7).

## 2. Carte

| Champ                     | Valeur                                                       |
| ------------------------- | ------------------------------------------------------------ |
| Genre                     | `unlock` tirable (débloque pour de bon, comme l'Inverseur)   |
| Filet de sécurité         | aucun                                                        |
| Exemplaires par carte     | sans objet : posé sans limite une fois débloqué              |
| Carte unique (`maxPicks`) | oui (1)                                                      |
| Prérequis                 | × débloquée (`requires: [{ building: 'multiplier' }]`)       |
| Niveau minimum            | 16                                                           |
| Courbe de poids de départ | `flat(5)`, comme l'Inverseur (`flat(4)` jusqu'au 2026-12-26) |
| **Niveau repère**         | 22 (`BENCHMARK_LEVELS`)                                      |

## 3. Bâtiment

| Champ                | Valeur                                                                                                                                                                                                                                          |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opération            | `digitsum` (registre, `inputs: ['A']`) : somme des chiffres de \|A\|, signe de A gardé, **un seul passage** (99 → 18, pas 9). 0 → 0 ; \|INT_MIN\| compte comme INT_MAX ; jamais de saturation (82 au plus, pour 1 999 999 999). Une sortie `O`. |
| Empreinte et ports   | 1×2 pivotable, la même colonne que l'Inverseur : A en haut (faces N, O, E), O en bas (faces O, S, E). Pas de port B, donc pas de tampon B.                                                                                                      |
| Piste d'amélioration | additionneur (opération simple, comme l'Inverseur et la PR 15)                                                                                                                                                                                  |
| Vitesse de base      | celle de la piste (× 1)                                                                                                                                                                                                                         |
| Dessin               | craie rose (`#b8607a`), symbole Σ ; touche M (un Σ couché ; R, S et D sont pris)                                                                                                                                                                |

## 4. Éditions

| Édition    | Effet                         |
| ---------- | ----------------------------- |
| Brillante  | effet commun : vitesse × 1,25 |
| Légendaire | effet commun : vitesse × 1,5  |

## 5. Boutons du régleur et bornes

| Bouton                       | Valeur de départ | Borne basse | Borne haute |
| ---------------------------- | ---------------- | ----------- | ----------- |
| Facteur de poids de la carte | 1                | 0,2         | 3           |

## 6. Critères particuliers

Aucun seuil adapté. **Critère 2 n/a** : le Réducteur est listé dans `UNMODELED`. Pour que Σ m = n, il faut un m bien plus grand que n (n = 20 demande au moins 299), hors de la borne du modèle (n + plus grande valeur) ; et son vrai usage, recycler des sorties perdues, n'existe pas dans le modèle (pas d'usine simulée). L'indice d'opération (`OPERATION_HINTS.digitsum`, pas `up` seulement) reste juste, mais ne sert presque jamais.

## 7. Historique des simulations

| Date       | Commande                                 | Verdict (1 / 2 / 3 / 4)                         | Valeurs                      | Remarque                                                                    |
| ---------- | ---------------------------------------- | ----------------------------------------------- | ---------------------------- | --------------------------------------------------------------------------- |
| 2026-11-30 | `npm run sim -- --object reducer`        | ✓ 100 % / n/a / ✗ 0 % / n/a                     | `weightScale` = 1, repère 15 | repère par défaut (15) avant son niveau minimum (16) : critère 3 impossible |
| 2026-11-30 | `npm run sim -- --object reducer`        | ✓ 100 % / n/a / ✓ 80 % / n/a                    | `weightScale` = 1, repère 22 | 1re offre au niveau 18 en médiane                                           |
| 2026-11-30 | `npm run sim` (tout le catalogue)        | 13 objets sur 13 OK                             | inchangées                   | aucune régression                                                           |
| 2026-11-30 | `npm run tune -- reducer`                | contrôle ✓ 100 % / n/a / ✓ 85 % / n/a           | `weightScale` = 1 (inchangé) | les valeurs de départ respectent déjà les critères : rien à appliquer       |
| 2026-12-26 | `npm run sim`, graines 1, 1001 et 100001 | critère 3 : ✗ 45 / 42 / 47 % → ✓ 57 / 53 / 58 % | courbe `flat(4)` → `flat(5)` | passé sous le seuil quand l'Opposé a été relevé                             |

## 8. Décisions

- 2026-11-30, **déblocage permanent plutôt que bâtiment spécial** (choix de l'agent, délégué par l'auteur), comme l'Inverseur. En quantité limitée, un outil de recyclage resterait au placard (on ne pose pas son unique Réducteur sur un surplus) ; posé sans limite, il se glisse partout où un nombre traîne. Son effet est petit, donc pas besoin de le compter.
- 2026-11-30, **arrivée au niveau 16, poids 4** : Σ n'a d'intérêt que sur des nombres de plusieurs chiffres, qui deviennent courants vers les niveaux 14 à 18 (cibles de 248 à 727, − au niveau 14, ÷ au niveau 17). Après l'Inverseur (9) pour introduire d'abord l'idée d'un opérateur à une entrée. Pas de prérequis sur la carte Inverseur : la visibilité du Réducteur ne dépend pas d'un autre choix. Pas de filet (vu dans 80 à 85 % des parties avant le niveau 22).
- 2026-11-30, **un seul passage** plutôt que la racine numérique (réduire jusqu'à un chiffre), comme le proposait la PR 15 : plus prévisible, et 18 ou 27 restent atteignables. Une racine numérique ne sortirait que 1 à 9, déjà extractibles.
- 2026-11-30, **non modélisé** (`UNMODELED`) : voir §6.
- 2026-11-30, **craie rose** `#b8607a` : l'olive essayé d'abord se confondait avec l'Exposant. Rose, il reste dans la famille de l'Inverseur (prune) sans s'y confondre.

## 9. Retours de parties de test

-

Image de référence : [`reducer/scene-infobulle.jpg`](reducer/scene-infobulle.jpg) (3 ^ 3 = 27, puis Σ donne 9 ; infobulle sans ligne B). La capture de la carte dans une offre de palier (niveau 18) a été retirée du dépôt (issue 143).
