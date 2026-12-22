# Parties à thème

Quelques règles écrites après la graine (issue 157, étape 2 de l'issue 155). Des données, jamais du code.

`chalkflow::mine=even,goal=odd,start=add+div`

## Pour le joueur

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

## Écriture unique

L'ordre, la casse et les espaces ne comptent pas : `rulesText` écrit toujours les règles dans l'ordre du tableau. `x2` s'écrit `even`. Ce texte sert d'identité à la partie et il est gardé dans la sauvegarde (`rules`).

## Code

- `src/core/families.ts` : les familles.
- `src/config/rules.ts` : lecture, écriture, correspondance des gisements.
- `GameState.rules` : passé en paramètre à la génération. Aucun réglage global.

## Limites

- **Un thème peut être impossible** : gisements pairs et cibles impaires, sans ÷, bloquent dès le niveau 1. Le vérificateur est l'étape 3 (issue 158).
- **Balises** : leur nombre à brûler est tiré comme d'habitude, il peut être hors de portée dans un thème sans ÷.
- **Vieux liens** : si la génération change entre deux versions, un même texte peut donner une autre carte.
