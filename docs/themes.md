# Parties à thème

Quelques règles écrites après la graine (issues 157 et 158, étapes 2 et 3 de l'issue 155). Des données, jamais du code.

`chalkflow::mine=even,goal=odd,start=add+div`

## Pour le joueur

- **Sans rien écrire** : dans « Nouvelle partie », choisir un thème de la liste, ou « Modifier les règles ».
- **Où l'écrire** : champ « Graine » de « Nouvelle partie », ou lien `?seed=chalkflow::mine=even`.
- **Sans graine** (`::mine=even`) : la graine est tirée au hasard.
- **Texte invalide** : refusé, avec la règle en cause. Un lien refusé ouvre la dernière partie.
- **Mes parties** : `chalkflow` et `chalkflow::mine=even` sont deux parties. Les règles y sont écrites en clair.

## Les règles

| Règle   | Effet                                   | Valeurs                   |
| ------- | --------------------------------------- | ------------------------- |
| `mine`  | famille des gisements                   | une famille               |
| `goal`  | famille des cibles et des améliorations | une famille               |
| `start` | bâtiments offerts au départ             | bâtiments séparés par `+` |
| `ban`   | bâtiments jamais donnés ni proposés     | bâtiments séparés par `+` |
| `end`   | dernier niveau                          | 1 à 999                   |

- **Familles** : `even` (pairs), `odd` (impairs), `prime` (premiers), `palindrome`, `x3` à `x100` (multiples), `all` (normal).
- **Bâtiments** : `add`, `mul`, `sub`, `div`, `exp`, `storage`, `bridge`, `tunnel`, `sorter`, `satellite`, `reverse`, `reducer`, `square`, `negate`, `burner`.

## Ce que fait chaque règle

- **`mine`** : le k-ième nombre de la famille prend la place du k-ième nombre normal (1, 2… 9, 11…). Les places, les objets du tableau et le rythme de l'extraction ne bougent pas. Le 10 reste absent.
- **`goal`** : chaque cible devient le premier nombre de la famille à partir de la cible normale, toujours plus grand que la cible d'avant. Impairs : 1, 3, 5, 7, 11.
- **`start`** : le bâtiment n'est pas redonné par le fil rouge. La récompense suivante arrive donc plus tôt.
- **`ban`** : le fil rouge passe à la récompense suivante. Les cartes qui demandent ce bâtiment ne sortent pas non plus (sans ×, pas de Carré).
- **`end`** : la partie se termine après ce niveau, puis jeu libre.

## L'éditeur (« Nouvelle partie »)

- **Le texte du champ est le seul état** : chaque réglage le lit et l'écrit. Un texte tapé ou collé règle l'éditeur, et l'inverse.
- **Un bâtiment** se touche pour l'offrir (✓), l'interdire (✕), puis revenir à la normale.
- **Aperçu** : les premiers gisements et les premières cibles, avec la vraie graine. Sans graine, elle est tirée à l'ouverture du formulaire : l'aperçu, le lien et la partie lancée sont les mêmes.
- **Copier le lien** : écrit aussi la graine tirée dans le champ.
- **Thèmes proposés** (`THEMES`) : Pairs et impairs, Nombres premiers, Miroir, Table de 7, Sans multiplicateur, Sprint en 10 niveaux.

## Le vérificateur (`src/sim/feasible.ts`)

- Il joue le fil rouge niveau par niveau (40 au plus) et cherche une façon de fabriquer chaque cible avec les gisements et les bâtiments **donnés d'office**. Les cartes des magasins ne comptent pas : rien ne dit qu'elles sortiront.
- **« Jouable » est sûr.** « Aucune façon trouvée » veut dire que la recherche n'en a pas trouvé : elle liste les nombres jusqu'à 400, puis raisonne par sommes et produits.
- **Réparation** : il essaie d'offrir un, puis deux bâtiments parmi +, ÷, − et ×. Un bâtiment interdit le reste.
- **Améliorations hors de portée** : signalées, jamais bloquantes.
- On peut lancer un thème impossible : c'est un avertissement.
- Il ne dit pas si un thème est long ou amusant.

## Écriture unique

L'ordre, la casse et les espaces ne comptent pas : `rulesText` écrit toujours les règles dans l'ordre du tableau. `x2` s'écrit `even`. Ce texte sert d'identité à la partie et il est gardé dans la sauvegarde (`rules`).

## Code

- `src/core/families.ts` : les familles.
- `src/config/rules.ts` : lecture, écriture, correspondance des gisements.
- `src/sim/feasible.ts` : le vérificateur. `src/ui/rulesEditor.ts` : le formulaire.
- `GameState.rules` : passé en paramètre à la génération. Aucun réglage global.

## Limites

- **Au-delà du niveau 40**, rien n'est vérifié.
- **Balises** : leur nombre à brûler est tiré comme d'habitude, il peut être hors de portée dans un thème sans ÷.
- **Vieux liens** : si la génération change entre deux versions, un même texte peut donner une autre carte.
