# Trieur (`sorter`)

> **État** : proposé
> Proposition de l'auteur (2026-11-28) : un bâtiment débloqué pour de bon, une entrée, deux sorties (ce qui passe le filtre, le reste), un type de tri réglable par bâtiment ; les types de tri arrivent plus tard par les offres ; vitesse de tri sur une piste d'amélioration. Trois cartes : le Trieur (`sorter`) et deux cartes de types de tri (`sorter-compare`, `sorter-multiple`).

## 1. Idée et effet

- **En une phrase** : un bâtiment qui envoie chaque item sur sa sortie ✓ s'il passe le filtre réglé (par exemple « = 47 »), sur sa sortie ✗ sinon.
- **Pourquoi il rend les parties différentes** : on peut produire « en vrac » puis garder le bon nombre. Un tapis qui mélange plusieurs valeurs (fusions, sorties variables) devient exploitable, et on peut faire des boucles (« tant que < 50, rajoute 7 »).
- **Exemples** :
  - Niveau 8, cible 47 : une chaîne d'additionneurs alimentée par un tapis qui mélange des 5 et des 6 sort des sommes de 40 à 48. Sans Trieur, tout part au Hub et seuls les 47 comptent (environ 1 item sur 4) : il faut une usine exacte. Avec un Trieur « = 47 », les 47 vont au Hub et le reste repart dans la chaîne.
  - Avec la carte Comparaison : une boucle « + 7 » avec un Trieur « > 40 » transforme n'importe quel petit nombre en un nombre de 41 à 47.
  - Avec la carte Multiples : séparer les pairs et les impairs d'un tapis (« multiple de 2 »), ou isoler les multiples de 9 avant un ÷ 9.

## 2. Cartes

Trois cartes, toutes uniques.

| Champ                     | `sorter` (Trieur, tri « = n » compris)  | `sorter-compare` (tris « > n » et « < n ») | `sorter-multiple` (tri « multiple de k ») |
| ------------------------- | --------------------------------------- | ------------------------------------------ | ----------------------------------------- |
| Genre                     | `unlock` tirable (débloque pour de bon) | `filter` (nouveau genre)                   | `filter`                                  |
| Filet de sécurité         | `pity: 4`                               | aucun                                      | aucun                                     |
| Carte unique (`maxPicks`) | 1                                       | 1                                          | 1                                         |
| Prérequis                 | × débloquée                             | carte `sorter` prise                       | carte `sorter` prise                      |
| Niveau minimum            | 8                                       | 12                                         | 16                                        |
| Courbe de poids de départ | `flat(6)`                               | `flat(5)`                                  | `flat(4)`                                 |
| **Niveau repère**         | 12                                      | 18                                         | 22                                        |

## 3. Bâtiment

| Champ                | Valeur                                                                                                                                                                                                                                                                                                                                        |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Règle                | Un item à la fois, sans calcul : il ressort tel quel par ✓ s'il passe le filtre, par ✗ sinon. Filtres : `eq` (x = n), `gt` (x > n), `lt` (x < n), `mul` (x multiple de k : x mod k = 0, négatifs compris, 0 est multiple de tout). n entre INT_MIN et INT_MAX ; k entre 1 et INT_MAX (k = 1 laisse tout passer). Pas d'opération du registre. |
| Blocage              | Si la sortie de l'item en tête est pleine, le Trieur attend (rien ne se perd, comme partout dans le jeu). Une sortie ✗ non reliée bloque donc dès le premier item refusé.                                                                                                                                                                     |
| Réglage              | Par bâtiment : type de tri (parmi ceux débloqués) et nombre. Un nouveau Trieur reprend le dernier réglage ; le tout premier vaut « = cible du niveau ». Copier, coller et déplacer gardent le réglage.                                                                                                                                        |
| Empreinte et ports   | 2×2 pivotable, comme le diviseur : entrée sur la rangée du haut (faces N, W, E), ✓ en bas à gauche (W, S), ✗ en bas à droite (S, E). Tampon d'entrée 4, tampons de sortie 2.                                                                                                                                                                  |
| Piste d'amélioration | nouvelle piste `sorter`, active dès que le Trieur est débloqué (avec les Améliorations)                                                                                                                                                                                                                                                       |
| Vitesse              | items par seconde : 2, 3, 4, 5, 6, 7, 8, 10 (niveaux 1 à 8), puis + 0,1 par niveau, plafond 20 (comme les tapis). Suite des nombres à livrer : 40, 130, 300, 700, 1 500, 3 200, 7 000, 15 000, 32 000, 68 000.                                                                                                                                |
| Dessin               | craie bleu ardoise, entonnoir à deux branches (outil) ; sur le bâtiment, le filtre écrit (« = 47 », « > 40 », « < 9 », « ÷ 3 ») ; touche T                                                                                                                                                                                                    |

## 4. Éditions

| Édition    | Effet                         |
| ---------- | ----------------------------- |
| Brillante  | effet commun : vitesse × 1,25 |
| Légendaire | effet commun : vitesse × 1,5  |

## 5. Boutons du régleur et bornes

| Bouton                              | Valeur de départ | Borne basse | Borne haute |
| ----------------------------------- | ---------------- | ----------- | ----------- |
| Facteur de poids, `sorter`          | 1                | 0,2         | 3           |
| Facteur de poids, `sorter-compare`  | 1                | 0,2         | 3           |
| Facteur de poids, `sorter-multiple` | 1                | 0,2         | 3           |

Pas de bouton de vitesse : le Trieur n'est pas un bâtiment spécial et le modèle de coût ne le voit pas.

## 6. Critères particuliers

- Les trois cartes vont dans `UNMODELED` : le modèle de coût ne simule ni tapis mélangés ni boucles, donc le critère 2 vaut « n/a » et le critère 1 reste à 1 (sans effet mesurable).
- Critère 4 : n/a (cartes uniques).
- Seul le critère 3 (visible) est vraiment jugé, avec les repères 12, 18 et 22. Le simulateur dit **quand** le joueur voit les cartes, pas **quand** elles deviennent utiles : la partie de test tranche.

## 7. Historique des simulations

| Date | Commande | Verdict (1 / 2 / 3 / 4) | Valeurs | Remarque |
| ---- | -------- | ----------------------- | ------- | -------- |

## 8. Décisions

- 2026-11-28, **proposition** : un bâtiment ordinaire (posé sans limite une fois débloqué), pas un bâtiment spécial, et hors du registre des opérations (une seule entrée, aucun calcul). Il a sa propre étape dans le tick, comme le stockage.

## 9. Retours de parties de test

-
