# Marqueurs (`markers`)

> **État** : codé
> Issue 108. L'outil Marqueur (⚑, touche `B`, outil `marker` de la famille Réglages de la barre de construction, à côté de Priorité depuis l'issue 144) n'est plus là dès le début : il arrive par cette carte.

## 1. Idée et effet

- **En une phrase** : débloque l'outil Marqueur, qui pose sur une case un petit drapeau avec un texte libre (40 caractères), lisible même tout dézoomé.
- **Pourquoi il rend les parties différentes** : une carte de confort, prise contre un bâtiment ou une édition. Elle devient utile quand l'usine s'étale (satellites, filons éphémères dès le niveau 12, balises au 14, téléporteurs au 18) : on note où se trouve une ligne ou un avant-poste.
- **Exemples** :
  - sans la carte, l'avant-poste du gisement de 47, à 60 cases du Hub, se retrouve en balayant la carte ;
  - avec la carte, un drapeau « ligne des 47 » reste lisible au zoom le plus faible (les marqueurs sont la dernière couche affichée) : on le voit d'un coup d'œil.

## 2. Carte

| Champ                     | Valeur                                                               |
| ------------------------- | -------------------------------------------------------------------- |
| Genre                     | `feature` tirable (`drawable: true`), effet `{ feature: 'markers' }` |
| Filet de sécurité         | `pity: 5`                                                            |
| Carte unique (`maxPicks`) | oui (1)                                                              |
| Prérequis                 | aucun                                                                |
| Niveau minimum            | 12                                                                   |
| Courbe de poids de départ | `flat(4)`                                                            |
| **Niveau repère**         | 16                                                                   |

## 3. Bâtiment (si l'objet en est un)

Sans objet : la carte débloque un outil d'interface.

## 4. Éditions

Sans objet.

## 5. Boutons du régleur et bornes

| Bouton                       | Valeur de départ | Borne basse | Borne haute |
| ---------------------------- | ---------------- | ----------- | ----------- |
| Facteur de poids de la carte | 1                | 0,2         | 3           |

## 6. Critères particuliers

- Critère 2 « n/a » : effet non modélisé (`UNMODELED`), un marqueur ne change aucun coût.
- Critère 4 « n/a » : carte à `maxPicks`.

## 7. Historique des simulations

| Date       | Commande                          | Verdict (1 / 2 / 3)               | Valeurs               | Remarque                                                                                   |
| ---------- | --------------------------------- | --------------------------------- | --------------------- | ------------------------------------------------------------------------------------------ |
| 2026-12-08 | `npm run sim -- --object markers` | ✓ 100 % / n/a / ✓ 100 %           | `weightScale` = 1     | 1re offre au niveau 15 (médiane)                                                           |
| 2026-12-08 | `npm run sim`                     | ✓ 100 % / n/a / ✓ 100 %           | `weightScale` = 1     | autres objets : visibilité un peu plus basse, toujours au-dessus du seuil (voir décisions) |
| 2026-12-08 | `npm run tune -- markers`         | ✓ / n/a / ✓ (réglage et contrôle) | `weightScale` = 1 → 1 | rien à changer                                                                             |

## 8. Décisions

- 2026-12-08 carte tirable avec filet (`pity: 5`), comme Origine des nombres : une carte de confort face à un bâtiment serait souvent écartée, le filet garantit que le joueur la voit.
- 2026-12-08 niveau minimum 12, l'arrivée des satellites et des filons éphémères (premiers avant-postes).
- 2026-12-08 avant la carte, le bouton ⚑ est caché, la touche `B` ne fait rien, l'outil est absent de la barre de construction (souris et tactile). Un seul point de passage : `Tools.isAvailable('marker')`. Le bouton ⋯ de la barre du haut (écran étroit) se cache quand il ne contient plus rien.
- 2026-12-08 **pas de migration** (comme l'issue 107) : des marqueurs déjà posés restent affichés et cliquables, mais on n'en pose pas de nouveaux sans la carte.
- 2026-12-08 mini-carte (#100) indépendante : elle affichera les marqueurs s'il y en a, sans exiger cette carte. Une fusion en carte « Cartographie » reste possible plus tard.
- 2026-12-08 démo animée : l'outil Marqueur, un clic sur une case, le texte « ligne des 47 » qui s'écrit lettre à lettre, puis un dézoom où seul le drapeau reste lisible. Un cercle de craie entoure ⚑ jusqu'au premier marqueur posé.
- 2026-12-18 (issue 144, capture `markers/jeu-barre-reglages.jpg`) le bouton ⚑ quitte la barre du haut, qui ne garde que les actions globales. Le Marqueur se pose sur une case comme une priorité : il rejoint la famille Réglages (priorité, édition, marqueur) de la barre de construction. Le cercle de craie entoure son bouton, et le bouton de la famille quand la barre est repliée. Le bouton ⋯ (écran étroit) ne regroupe plus que ∑.

## 9. Retours de parties de test

- Partie proposée : `?debug=1`, puis dans la console `__chalkflow.setLevel(12)` et `__chalkflow.forceOffer(['markers'])`. Vérifier la démo, la craie sur l'outil ⚑ de la barre de construction, puis `B` et un marqueur posé loin du Hub.
