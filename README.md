# Chalkflow

Jeu d'usine à nombres pour navigateur : extraire des nombres, les transporter sur des tapis, les combiner avec des opérateurs (+, ×, −, ÷, ^) et livrer au Hub les nombres demandés.

Version jouable en ligne : https://vbouchet31.github.io/sumflow/

## Le jeu

- **Extraire** : un extracteur posé sur un gisement sort son nombre en continu.
- **Transporter** : les tapis se tracent en L, se divisent, fusionnent et se croisent par des ponts.
- **Combiner** : additionneur, multiplicateur, soustracteur, diviseur (quotient et reste) et exposant.
- **Livrer** : le Hub demande un nombre par niveau. 30 niveaux, puis des niveaux générés sans fin.
- **Améliorer** : livrer certains nombres accélère les tapis, les extracteurs et les opérateurs.
- **Éditer** : copier, coller, pivoter, miroir, annuler, marqueurs, stockages.
- **Partager** : chaque copie devient un plan nommé, partageable par un code texte (voir [`docs/plans.md`](docs/plans.md)).

La carte est infinie et générée à partir d'une graine : un nombre ou un mot (ton pseudo…), saisi dans « Nouvelle partie » ou passé dans l'URL (`?seed=42`, `?seed=chalkflow`). Les majuscules et les espaces en trop ne comptent pas, les accents si. Chaque graine a sa partie, sauvegardée dans le navigateur : le menu « Mes parties » permet d'en mener plusieurs, de les recommencer ou de les supprimer (voir [`docs/parties.md`](docs/parties.md)). Des règles peuvent suivre la graine, comme `chalkflow::mine=even` (voir [`docs/themes.md`](docs/themes.md)). Le menu permet aussi d'exporter la partie ou d'en importer une. Interface en français et en anglais.

Spécification complète dans [`PLAN.md`](PLAN.md), avancement dans [`docs/PROGRESS.md`](docs/PROGRESS.md), choix de conception dans [`docs/DECISIONS.md`](docs/DECISIONS.md).

## Commandes

| Action                                           | Entrée                                                                                                                                                       |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Déplacer la caméra                               | `W A S D` (touches physiques, donc `Z Q S D` en AZERTY) ou flèches ; `Shift` = ×3                                                                            |
| Déplacer à la souris                             | clic droit ou molette maintenus + glisser                                                                                                                    |
| Zoom                                             | molette, centré sur le curseur                                                                                                                               |
| Retour au Hub                                    | `H`                                                                                                                                                          |
| Bâtiments                                        | `1` à `9` (tapis, extracteur, opérateurs, stockage, pont), `P` priorité, `R` / `Shift+R` pivoter                                                             |
| Bâtiment spécial                                 | `0` (dès le premier exemplaire, pastille = exemplaires libres) ; `0` de nouveau : l'édition suivante (Base, Brillante, Légendaire)                           |
| Démolir, effacer                                 | `X` / `C` (dès la carte Tampon) puis glisser une zone (clic = un objet) ; `Suppr` = démolir l'objet survolé                                                  |
| Copier / couper / coller                         | dès la carte Copier-coller : `Ctrl+C` / `Ctrl+X` puis glisser ; `Ctrl+V` : clic ou glisser, `R` pivoter, `F` miroir, `Shift+molette` historique              |
| Sélection d'une zone                             | outil Sélection puis glisser : Copier et Couper apparaissent au-dessus de la barre (ou `Ctrl+C` / `Ctrl+X`)                                                  |
| Plans partagés                                   | dès la carte Copier-coller : outil Sélection, glisser, « Créer un plan » ; bouton « Plans » ou Menu › Plans partagés (nom, code à partager, aperçu zoomable) |
| Loupe (chercher un gisement)                     | `L` (dès la carte Loupe), une valeur puis `Entrée` ; `‹` `›` pour les suivants                                                                               |
| Marqueur, pipette                                | `B` puis clic (dès la carte Marqueurs) ; `E` sur un objet                                                                                                    |
| Éditions                                         | `G` (dès la première carte Édition) puis clic sur un bâtiment ; `G` de nouveau : l'autre variante (Brillante, Légendaire)                                    |
| Bâtiment sélectionné                             | clic sans outil : une bulle à côté propose Pivoter, Copier (même orientation), les éditions libres, Retirer l'édition et Supprimer                           |
| Annuler / rétablir                               | `Ctrl+Z` / `Ctrl+Y` (ou `Ctrl+Shift+Z`)                                                                                                                      |
| Panneaux                                         | `U` améliorations, `N` nombres livrés (après la carte Nombres livrés)                                                                                        |
| Menu (sauvegarde, export, import, options, aide) | `Échap` (sans outil actif)                                                                                                                                   |
| Écran de choix de récompense                     | clic, `Entrée` ou `Espace` sur une carte : la retourner ; « Choisir » ; `Échap` = choisir plus tard                                                          |
| Pause                                            | `Espace`                                                                                                                                                     |
| Performances (FPS, temps de simulation, objets)  | `F3`                                                                                                                                                         |

Les panneaux et le menu s'utilisent aussi au clavier seul : `Tab`, `Entrée`, `Échap`.

### Écran tactile

Le jeu se joue au doigt sur tablette et sur téléphone tenu en paysage (en portrait, il reste utilisable). Une souris branchée garde les commandes ci-dessus.

| Action                          | Geste                                                                                |
| ------------------------------- | ------------------------------------------------------------------------------------ |
| Déplacer la carte               | glisser à un doigt sans outil, ou à deux doigts                                      |
| Zoom                            | pincer à deux doigts                                                                 |
| Construire                      | toucher pour poser ; glisser trace un tapis ou ajuste un bâtiment avant de lâcher    |
| Tracer plus loin que l'écran    | amener le doigt près du bord : la carte défile                                       |
| Abandonner un tracé             | poser un deuxième doigt                                                              |
| Pivoter, miroir, coude, quitter | boutons au-dessus de la barre de construction                                        |
| Copier, couper une zone         | outil Sélection, glisser, puis Copier ou Couper                                      |
| Coller                          | toucher pour déplacer l'aperçu, puis « Poser »                                       |
| Inspecter un objet              | le toucher sans outil                                                                |
| Pivoter, copier, supprimer      | toucher le bâtiment, puis la bulle à côté de lui                                     |
| Appliquer une édition           | outil Édition puis toucher le bâtiment, ou sa bulle (Brillante, Légendaire, Retirer) |
| Pipette                         | appui long sur un objet                                                              |
| Récompense                      | toucher une carte la retourne, puis « Choisir »                                      |
| Pause, annuler, panneaux, menu  | boutons en haut à droite                                                             |

Le jeu peut être installé sur l'écran d'accueil (menu du navigateur, « Ajouter à l'écran d'accueil ») : il s'ouvre alors en plein écran. Sur iPhone et iPad, c'est aussi ce qui met la sauvegarde à l'abri : Safari peut effacer les données d'un site non installé resté quelques jours sans visite. Dans tous les cas, le menu permet d'exporter la partie.

## Développement

Prérequis : Node.js 22.12 ou plus.

```bash
npm install
npm run dev
```

| Script                        | Rôle                                                                                      |
| ----------------------------- | ----------------------------------------------------------------------------------------- |
| `npm run dev`                 | Serveur de dev Vite                                                                       |
| `npm run build`               | Typecheck + build de production dans `dist/`                                              |
| `npm run preview`             | Sert le build                                                                             |
| `npm test`                    | Tests unitaires (Vitest)                                                                  |
| `npm run test:e2e`            | Tests e2e (Playwright, Chromium) contre `vite preview` ; lancer `npm run build` avant     |
| `node scripts/make-icons.mjs` | Régénère les icônes d'installation (PNG) depuis `public/favicon.svg`                      |
| `npm run lint`                | ESLint + Prettier (vérification)                                                          |
| `npm run format`              | Formate le code avec Prettier                                                             |
| `npm run typecheck`           | `tsc --noEmit`                                                                            |
| `npm run bench`               | Bench de la simulation : scénario de référence, échoue au-delà de 4 ms par tick           |
| `npm run bench:render`        | Temps de dessin d'une usine dense, après `npm run build` (à comparer entre deux branches) |
| `npm run sim`                 | Simulateur d'équilibre : parties simulées, rapport des critères (voir plus bas)           |
| `npm run tune -- <id>`        | Régleur d'un objet : propose des valeurs ; `--apply` les écrit dans `tuning.json`         |

## Simulateur et régleur

Outils d'équilibrage des objets ([`PLAN-objets.md`](PLAN-objets.md) §3 à §5, choix dans [`docs/DECISIONS.md`](docs/DECISIONS.md)). Ils rejouent les vrais tirages d'offres, sans usine : un modèle de coût donne le temps de chaque niveau. Le code est dans `src/simtools/`, lancé par `scripts/run-ts.mjs` (module runner de Vite, aucune dépendance en plus).

```bash
npm run sim                                   # 60 graines × 14 stratégies, niveaux 1 à 60
npm run sim -- --seeds 30 --seed-offset 1000  # autres graines
npm run sim -- --object concat                # un seul objet (object: et once:, plus natural, random, new, minimal)
npm run sim -- --strategies natural,once:eventail --max-level 30
npm run tune -- edition-legendaire            # propose, n'écrit rien
npm run tune -- edition-legendaire --apply    # écrit src/config/tuning.json (si les critères passent)
```

- **Rapport** : un Markdown dans le terminal (indices par tranche de niveaux et par stratégie, apparitions, prises, verdict des 3 critères par objet ; objets factices à part ; cartes du fil rouge dans un tableau « Socle », pour information, jamais jugées), un JSON détaillé dans `sim-reports/` (ignoré par git). `--json FICHIER` le place ailleurs, `--no-json` ne l'écrit pas.
- **Stratégies d'un objet** : `object:<id>` le prend à chaque offre (critère 1, abus), `once:<id>` la première fois puis joue `natural` (critère 2, vaut-il la carte qu'il remplace).
- **Options communes** : `--seeds`, `--seed-offset`, `--max-level`, `--workers` (fils d'exécution, par défaut les cœurs ; `1` sans fil, même résultat). Régleur : `--control-seeds`, `--control-offset` (graines de contrôle, tout le catalogue), `--apply`, `--accept-regressions`. `--help` les liste.
- **Code de sortie du régleur** : 0 si les valeurs actuelles ou proposées respectent les critères (un écart dans la marge de bruit est seulement « à surveiller ») ; 1 sinon (aucune valeur dans les bornes, échec net sur les graines de contrôle ou régression nette d'un autre objet) : rien n'est alors écrit ; 2 pour une commande mal formée (dont une carte du socle, qui ne se règle pas).
- **Durée** sur 4 cœurs : `npm run sim` environ 40 s (840 parties) ; `npm run tune` de 40 s (`concat`, déjà bon, deux boutons) à 1 min 15 (`edition-brillante`).

## Performances

Scénario de référence (`src/debug/reference.ts`) : 20 000 tuiles de tapis, 1 000 bâtiments, environ 15 000 items.

- **Simulation** : `npm run bench` mesure le temps moyen d'un tick et échoue au-delà de 4 ms.
- **Rendu** : ouvrir le jeu avec `?debug=1`, lancer `__chalkflow.loadReference()` dans la console d'une partie neuve, puis `F3` pour lire les FPS à différents zooms.
- **Lighthouse** : `npm run build && npm run preview`, puis `npx lighthouse http://localhost:4173/ --only-categories=performance` (objectif : 90 ou plus).

Outils de debug : `?debug=1` expose `window.__chalkflow` (poser des bâtiments, avancer le temps, débloquer, etc.) et affiche un petit panneau (graine, ticks, curseur, zoom). `?tutorial=0` empêche les fiches tutoriel de s'ouvrir seules (tests e2e). `?pick=natural|first|random` choisit seul les récompenses en attente (tests e2e) ; sans ce paramètre (ou avec `none`), le joueur choisit à l'écran ; `__chalkflow.offer()`, `forceOffer()`, `choose()` et `grant()` manipulent les offres.

## Déploiement

GitHub Actions (`.github/workflows/deploy.yml`) lance lint, typecheck, tests et build, et en parallèle les e2e répartis sur 4 machines, sur chaque PR et chaque push sur `main`, puis déploie sur GitHub Pages (`main` seulement).

Réglage requis une fois : **Settings > Pages > Source : GitHub Actions**.

## Crédits

Aucune dépendance à l'exécution : TypeScript, Canvas 2D et WebAudio, outillés avec Vite, Vitest et Playwright.

Polices embarquées dans `public/fonts`, sous licence [SIL Open Font License 1.1](https://openfontlicense.org) (textes de licence à côté des fichiers) : [Patrick Hand](https://fonts.google.com/specimen/Patrick+Hand) de Patrick Wagesreiter et [Fredericka the Great](https://fonts.google.com/specimen/Fredericka+the+Great) de Tart Workshop.

## Licence

MIT, voir [`LICENSE`](LICENSE). Les polices de `public/fonts` restent sous leur propre licence (SIL OFL 1.1).
