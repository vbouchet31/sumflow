# Trieur (`sorter`)

> **État** : réglé (arrivée repoussée au niveau 13 le 2026-12-28, retour de l'auteur : inutile en début de partie ; partie de test à faire)
> Proposition de l'auteur (2026-11-28) : un bâtiment débloqué pour de bon, une entrée, deux sorties (ce qui passe le filtre, le reste), un type de tri réglable par bâtiment ; les types de tri arrivent plus tard par les offres ; vitesse de tri sur une piste d'amélioration. Trois cartes : le Trieur (`sorter`) et deux cartes de types de tri (`sorter-compare`, `sorter-multiple`).

## 1. Idée et effet

- **En une phrase** : un bâtiment qui envoie chaque item sur sa sortie ✓ s'il passe le filtre réglé (par exemple « = 47 »), sur sa sortie ✗ sinon.
- **Pourquoi il rend les parties différentes** : on peut produire « en vrac » puis garder le bon nombre. Un tapis qui mélange plusieurs valeurs (fusions, sorties variables) devient exploitable, et on peut faire des boucles (« tant que < 50, rajoute 7 »).
- **Exemples** :
  - Niveau 13, cible 174, gisements jusqu'à 8 : une chaîne qui multiplie puis additionne, alimentée par un tapis qui mélange des 7 et des 8, sort des nombres de 168 à 180. Sans Trieur, tout part au Hub et seuls les 174 comptent : il faut une usine exacte. Avec un Trieur « = 174 », les 174 vont au Hub et le reste repart dans la chaîne.
  - Avant le niveau 13 (cibles de 19 à 82, chaque ligne sort un seul nombre), il n'y a rien à trier : c'est pourquoi la carte n'arrive pas plus tôt.
  - Avec la carte Comparaison (niveau 15, cible 324) : une boucle « + 8 » avec un Trieur « > 316 » transforme n'importe quel petit nombre en un nombre de 317 à 324.
  - Avec la carte Multiples : séparer les pairs et les impairs d'un tapis (« multiple de 2 »), ou isoler les multiples de 9 avant un ÷ 9.

## 2. Cartes

Trois cartes, toutes uniques.

| Champ                     | `sorter` (Trieur, tri « = n » compris)  | `sorter-compare` (tris « > n » et « < n ») | `sorter-multiple` (tri « multiple de k ») |
| ------------------------- | --------------------------------------- | ------------------------------------------ | ----------------------------------------- |
| Genre                     | `unlock` tirable (débloque pour de bon) | `filter` (nouveau genre)                   | `filter`                                  |
| Filet de sécurité         | `pity: 4`                               | aucun                                      | aucun                                     |
| Carte unique (`maxPicks`) | 1                                       | 1                                          | 1                                         |
| Prérequis                 | aucun (× retiré le 2026-12-09)          | carte `sorter` prise                       | carte `sorter` prise et ÷ débloqué        |
| Niveau minimum            | 13                                      | 15                                         | 18                                        |
| Courbe de poids de départ | `flat(6)`                               | `flat(5)`                                  | `flat(4)`                                 |
| **Niveau repère**         | 16                                      | 21                                         | 24                                        |

## 3. Bâtiment

| Champ                | Valeur                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Règle                | Un item à la fois, sans calcul : il ressort tel quel par ✓ s'il passe le filtre, par ✗ sinon. Filtres : `eq` (x = n), `gt` (x > n), `lt` (x < n), `mul` (x multiple de k : x mod k = 0, négatifs compris, 0 est multiple de tout). n entre INT_MIN et INT_MAX ; k entre 1 et INT_MAX (k = 1 laisse tout passer). Pas d'opération du registre.                                                    |
| Blocage              | Si la sortie de l'item en tête est pleine, le Trieur attend (rien ne se perd, comme partout dans le jeu). Une sortie ✗ non reliée bloque donc dès le premier item refusé.                                                                                                                                                                                                                        |
| Réglage              | Par bâtiment : type de tri (parmi ceux débloqués) et nombre. Un nouveau Trieur reprend le dernier réglage ; le tout premier vaut « = cible du niveau ». Copier, coller et déplacer gardent le réglage.                                                                                                                                                                                           |
| Empreinte et ports   | 2×2 pivotable, comme le diviseur : entrée sur la rangée du haut (faces N, W, E), ✓ en bas à gauche (W, S), ✗ en bas à droite (S, E). Tampon d'entrée 4, tampons de sortie 2.                                                                                                                                                                                                                     |
| Piste d'amélioration | nouvelle piste `sorter`, active dès que le Trieur est débloqué (avec les Améliorations)                                                                                                                                                                                                                                                                                                          |
| Vitesse              | items par seconde : 2, 3, 4, 5, 6, 7, 8, 10 (niveaux 1 à 8), puis + 0,1 par niveau, plafond 20 (comme les tapis). Une balise allumée la multiplie par 1,5 (jusqu'à 2), en plus de l'édition : jusqu'à × 3 (Trieur légendaire sous balise légendaire), au-delà du plafond comme pour les opérateurs. Suite des nombres à livrer : 40, 130, 300, 700, 1 500, 3 200, 7 000, 15 000, 32 000, 68 000. |
| Dessin               | craie bleu ardoise, entonnoir à deux branches (outil) ; sur le bâtiment, le filtre écrit (« = 47 », « > 40 », « < 9 », « ÷ 3 ») ; touche T                                                                                                                                                                                                                                                       |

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
- Seul le critère 3 (visible) est vraiment jugé, avec les repères 16, 21 et 24. Le simulateur dit **quand** le joueur voit les cartes, pas **quand** elles deviennent utiles : la partie de test tranche.

## 7. Historique des simulations

| Date       | Commande                                                                                                  | Verdict (1 / 2 / 3 / 4)                                                                                                      | Valeurs                   | Remarque                                                                                                                                                                                                                                                                                                                                   |
| ---------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-11-28 | `npm run sim`                                                                                             | `sorter` ✓ 100 % / n/a / ✓ 93 % / n/a ; `sorter-compare` ✓ / n/a / ✓ 100 % / n/a ; `sorter-multiple` ✓ / n/a / ✓ 100 % / n/a | `weightScale` = 1 (les 3) | 1re offre en médiane aux niveaux 8, 12 et 16 (le niveau minimum). Les 8 objets passent. Autres objets, avant → après : Édition brillante visible 97 → 92 %, critère 4 29 → 18 % ; légendaire 100 → 98 %, 32 → 21 % ; Concaténateur 1re offre niveau 9 → 10. Partie `random` : niveau 20 en 1,7 h (1,6 h avant), niveau 30 inchangé (3,3 h) |
| 2026-11-28 | `npm run sim`, `minLevel` du Trieur à 6, 10 et 12                                                         | 3. visible : ✓ 100 % / ✓ 75 % / ✗ 0 % (repère 12)                                                                            | `weightScale` = 1         | la 1re offre tombe au niveau minimum (6, 10, 12) : c'est lui qui fixe le déblocage. À 6 (sans prérequis ×), l'Édition brillante passe à 88 % de visibilité ; à 12, il faudrait repousser le repère                                                                                                                                         |
| 2026-11-28 | `npm run tune -- sorter`, `sorter-compare`, `sorter-multiple`                                             | réglage et contrôle ✓                                                                                                        | inchangées (1)            | les valeurs de départ respectent déjà les critères : rien à appliquer                                                                                                                                                                                                                                                                      |
| 2026-12-09 | `npm run sim` (Trieur niveau 6 sans ×, Nombres livrés niveau 6, Éventail niveau 8)                        | `sorter` ✓ 100 % / n/a / ✓ 100 % / n/a                                                                                       | `weightScale` = 1         | 1re offre au niveau 6 (médiane). Aucune régression, 20 objets sur 21 OK comme avant (Filon éphémère déjà « à revoir »). Visibilité, avant → après : Édition brillante 82 → 70 %, légendaire 90 → 72 %, Trieur 78 → 100 %. Rythme de la partie `random` inchangé                                                                            |
| 2026-12-28 | `npm run sim`, niveaux 13 / 15 / 18 (÷ exigé pour Multiples), repères inchangés 16 / 18 / 22              | `sorter` ✓ 100 % ; `sorter-compare` ✗ 37 % ; `sorter-multiple` ✓ 50 %                                                        | `weightScale` = 1         | 1re offre : Trieur niveau 14, Comparaison 20, Multiples 22. Les filtres arrivent plus tard, mais leur repère n'avait pas bougé. `npm run tune -- sorter-compare` proposait 1,6 (52 %, juste au seuil) ; `sorter-multiple` tombait à 33 % sur les graines de contrôle                                                                       |
| 2026-12-28 | `npm run sim`, repères 16 / 21 / 24 (même écart qu'avant entre niveau minimum et repère pour les filtres) | `sorter` ✓ 100 % ; `sorter-compare` ✓ 60 % ; `sorter-multiple` ✓ 67 % (tous OK)                                              | `weightScale` = 1         | 25 objets sur 26 OK. `reducer` 53 → 48 % (dans la marge de bruit de 7 points : à surveiller ; 55 à 57 % sur les graines de contrôle). Visibilité, avant → après : Édition brillante 67 → 80 %, légendaire 73 → 92 %, Copier-coller 1re offre niveau 11 → 6. Le Copieur échoue sur les graines de contrôle (42 %) déjà sur `main`           |
| 2026-12-28 | `npm run tune -- sorter-compare`, `sorter-multiple` (repères 21 et 24)                                    | contrôle : ✓ 67 % ; ✓ 50 %                                                                                                   | inchangées (1)            | rien à appliquer                                                                                                                                                                                                                                                                                                                           |

## 8. Décisions

- 2026-12-28, **arrivée repoussée** (retour de l'auteur : « il n'a aucun intérêt au début de la partie ») :
  - Trieur : niveau minimum **6 → 13**, repère 12 → 16. Avant le niveau 13, les cibles vont de 19 à 82 et chaque ligne sort un seul nombre : rien à trier. Au niveau 13, la cible double (82 → 174) et chaque niveau a 2 magasins.
  - Comparaison : **12 → 15**, repère 18 → 21. Multiples : **16 → 18**, avec le **÷** en prérequis (fin du niveau 17), repère 22 → 24. Les repères gardent l'écart d'avant avec le niveau minimum ; poids inchangés.
  - Le 1er magasin perd le Trieur : le **Copier-coller** passe du niveau 8 au niveau 6 pour le remplacer (`docs/objets/clipboard.md`).
  - Écarté pour l'instant : donner « > » et « < » avec le Trieur (une carte de moins, utile dès sa prise), car les filtres devaient arriver plus tard par les magasins.
- 2026-12-28, issue 203 : la **balise accélère le Trieur**, comme les autres bâtiments de calcul (`sorterCycle` lit `beaconSpeed`). L'infobulle donne la vitesse avec la balise et dit laquelle l'accélère ; la fumée de la balise monte du Trieur.
- 2026-11-28, **plan validé par l'auteur** (« ok ») : 3 cartes, niveaux 8, 12 et 16, piste `sorter`, filtres « = », « > », « < », « multiple de ».
- 2026-11-28, **proposition** : un bâtiment ordinaire (posé sans limite une fois débloqué), pas un bâtiment spécial, et hors du registre des opérations (une seule entrée, aucun calcul). Il a sa propre étape dans le tick, comme le stockage.

- 2026-11-28, **code** :
  - **Ports** : le Trieur réutilise les rôles du diviseur (entrée `A` sur ses deux tuiles du haut, ✓ = `Q`, ✗ = `R`) et leurs tampons (`inA`, `outQ`, `outR`). Tampons, vidage des sorties, priorités, déplacement et sauvegarde suivent sans code en plus ; seul le dessin écrit ✓ et ✗ au lieu de Q et R.
  - **Cycle** : un item à la fois, comme un opérateur ; l'item en tête attend si sa sortie est pleine (blocage en tête de file). Pas de flash de fin de cycle (à la vitesse d'un tapis, il clignoterait).
  - **Filtres possédés** : lus dans les choix (`picks`), pas d'état en plus. Le genre de carte `filter` est nouveau (étiquette « Tri » sur la carte).
  - **Réglage** : bouton « Filtre » dans la bulle du bâtiment sélectionné, puis une fenêtre (types possédés, nombre avec − et +, raccourci « Cible du niveau »). Changer un filtre s'annule (Ctrl+Z). Copier, coller et déplacer gardent le filtre. Un nouveau Trieur reprend le dernier filtre réglé ou posé ; le tout premier vaut « = cible du niveau ».
  - **Sauvegarde** : version inchangée (3). Le filtre est un champ optionnel du bâtiment ; une sauvegarde sans la piste `sorter` se charge avec la piste au niveau 1.
  - **Piste** : `sorter` ajoutée en dernier dans `TRACKS` (son rang sert au tirage de sa suite : les suites des autres pistes ne changent pas).
- 2026-11-28, **simulation** : `minLevel` est le seul vrai réglage du niveau de déblocage (le filet de sécurité et un petit tas d'objets font sortir la carte dès qu'elle est disponible). Gardé à 8 ; le simulateur ne dit pas si le Trieur est utile si tôt, la partie de test tranche.

- 2026-12-09, **arrivée avancée au 1er magasin** (issues 114, 115, 116, validé par l'auteur) : prérequis × retiré et niveau minimum 8 → 6. Aux niveaux 6 et 7, le tas ne comptait que les 2 Éditions et l'Éventail (le × n'arrive qu'à la fin du niveau 7) : magasins à 2 Éditions, Éventail sans 3e carte. Le Trieur sert sans × (sa fiche le montre avec des additionneurs seuls) et sa piste d'amélioration est la sienne. À confirmer en partie de test : est-il utile si tôt ?

## 9. Retours de parties de test

- 2026-12-28, l'auteur : « Le trieur se débloque beaucoup trop tôt. Il n'a aucun intérêt au début de la partie. » D'où le niveau 13 (section 8).
- Partie proposée : `?debug=1`, puis dans la console `__chalkflow.setLevel(13)` et `__chalkflow.forceOffer(['sorter', 'delivered'])`. Question : le Trieur sert-il dès le niveau 13, ou faut-il attendre la Comparaison ?
