---
name: ajouter-objet
description: Recette répétable pour ajouter, modifier ou rééquilibrer un objet de récompense de Chalkflow (bâtiment spécial, nouvelle opération, carte Édition, passif, méta). À partir de la proposition de l'auteur, présente un plan complet à valider en une fois (pas de série de questions). Utiliser dès que l'auteur propose une idée d'objet, veut changer les effets ou les poids d'un objet existant, ou demande de relancer l'équilibrage (npm run sim, npm run tune).
---

# Ajouter un objet de récompense

Cette skill est la recette de `PLAN-objets.md`. Elle sert d'une conversation à l'autre : **la mémoire d'un objet est sa fiche** `docs/objets/<id>.md`. Ne jamais compter sur une conversation précédente.

## 0. Avant tout

Vocabulaire : le **magasin** (aussi _shop_, _boutique_) est l'écran où l'on choisit une carte parmi plusieurs, c'est-à-dire une offre de palier (`PLAN-paliers.md` §2). « Le 2e magasin » = la 2e offre de palier de la partie. Dans le code, le mot reste `offer`.

1. Lire `PLAN-objets.md` (§2 à §5 : registre, simulateur, critères, régleur), `PLAN-paliers.md` (§3.4 et §3.5 : tirage des offres de palier, filet de sécurité ; §5 : simulateur à paliers, critère 4) et, dans `docs/DECISIONS.md`, les sections « Objets répétables » et « Paliers ».
2. Si la fiche `docs/objets/<id>.md` existe, la lire en entier : état, décisions, historique des simulations, retours de parties de test. Reprendre là où elle s'arrête.
3. Sinon, copier `docs/objets/_modele.md` vers `docs/objets/<id>.md` (identifiant court, en anglais, en kebab-case, comme les ids de cartes : `concat`, `hub-relay`).
4. Travailler sur la branche de développement indiquée par la session, jamais directement sur `main`.

## 1. Proposition complète (remplir la fiche d'un coup)

L'auteur valide presque toujours la recommandation : ne pas lui poser une question par point. **Trancher seul, présenter un plan complet en une seule réponse, puis appliquer les modifications qu'il demande.**

1. À partir de la proposition de l'auteur, **choisir une valeur pour chaque point de la fiche**, en s'appuyant sur le catalogue (`src/config/cards.ts`), les fiches existantes (`docs/objets/`) et les repères de `PLAN-objets.md` et `PLAN-paliers.md` :
   1. idée et effet en une phrase, puis 1 à 3 exemples chiffrés (avec et sans l'objet) ;
   2. genre de carte (`special`, `edition`, `passive`, `meta`). Il n'y a pas d'emplacement : les offres de palier tirent dans un seul tas, avec une règle de diversité par genre. Les genres `value`, `unlock` et `feature` sont réservés au fil rouge, donné d'office à chaque niveau (`drawable: false`) ;
   3. pour un bâtiment : opération exacte (cas limites : négatifs, 0, saturation à `INT_MIN` / `INT_MAX`), empreinte et ports, piste d'amélioration, vitesse de base, dessin à la craie ;
   4. éditions (effet commun ou propre) ;
   5. prérequis, niveau minimum, courbe de poids de départ, **niveau repère**, nombre de prises (`maxPicks` : un objet sans limite revient à chaque palier et se cumule) et filet de sécurité (`pity`) si l'objet doit être vu à coup sûr ;
   6. **boutons du régleur et leurs bornes** (rien d'autre ne pourra être réglé automatiquement) ;
   7. critères particuliers (sinon les 4 critères standard).
2. Remplir **toute** la fiche (état « proposé »), puis présenter le plan au format ci-dessous, en une seule réponse.
3. **Pas de liste de questions.** Un arbitrage d'équilibre se tranche par défaut et se signale dans « Choix structurants ». Ne poser une question (2 au maximum, dans la même réponse que le plan) que si **l'effet même** de l'objet est ambigu dans la proposition de l'auteur.
4. Si l'auteur répond « ok » : passer à la §2, puis à la §3, sans autre confirmation jusqu'au résumé de la §4. S'il demande des changements : les reporter dans la fiche et ne remontrer que les lignes modifiées.

Format du plan (une réponse, un écran) :

```markdown
## <Nom> (`<id>`) : plan

**En une phrase** : …
**Ce que ça change pour le joueur** : … (1 exemple chiffré, avec et sans l'objet)

| Point    | Choix                                                     | Pourquoi (1 phrase) |
| -------- | --------------------------------------------------------- | ------------------- |
| Carte    | genre, exemplaires, `maxPicks`, `pity`                    | …                   |
| Arrivée  | prérequis, niveau minimum, courbe de poids, niveau repère | …                   |
| Règle    | calcul exact et cas limites (bâtiment)                    | …                   |
| Bâtiment | empreinte et ports, piste, vitesse de base, dessin        | …                   |
| Éditions | effet commun ou propre                                    | …                   |
| Régleur  | boutons et bornes                                         | …                   |
| Critères | standard ou seuil adapté                                  | …                   |

**Choix structurants** (1 à 3, ceux qui changent le plus l'équilibre) :

- <choix retenu> plutôt que <alternative> : … (en une phrase)

**Ce que je vais faire** : fichiers touchés (une ligne), tests, `npm run sim -- --object <id>` puis `npm run tune -- <id>`.

**À surveiller** : 1 ou 2 risques d'équilibre.

→ Réponds « ok » pour lancer, ou indique ce qu'il faut changer.
```

Omettre les lignes sans objet (pas de ligne « Règle » ni « Bâtiment » pour une carte Édition).

## 2. Code

Points de passage pour une **nouvelle opération** sur un **bâtiment spécial** (le cas le plus complet) :

1. `src/config/operations.ts` : l'id dans `OperationId` et l'entrée dans `OPERATIONS` (symbole, sorties, `compute` pur et borné, `commutative`, `track`).
2. `src/simtools/hints.ts` : l'indice de décomposition de l'opération pour le modèle de coût (`OPERATION_HINTS`). Le typage l'exige. Respecter les règles du fichier (une proposition n'est jamais retirée quand on ajoute des valeurs).
3. `src/config/buildings.ts` : le type dans `SpecialType` et l'entrée de `SPECIAL_BUILDINGS` (`op`, `footprint`). Les ports de l'empreinte doivent correspondre à l'opération (un test le vérifie).
4. `src/config/colors.ts` (`BUILDING_COLORS`), `src/config/cards.ts` (`EDITION_EFFECTS`, la carte dans `CARDS` avec `drawable: true`, prérequis, `minLevel`, `maxPicks`, courbe, `pity`), `src/config/keymap.ts` si une touche est libre.
5. `src/config/tuning.json` : la ligne de l'objet avec ses valeurs par défaut ; les bornes propres dans `KNOB_OVERRIDES` de `src/config/tuning.ts` si la fiche en définit.
6. `src/i18n/fr.ts` et `src/i18n/en.ts` : `tool.<type>`, `card.<id>.title`, `card.<id>.text`, et la fiche tutoriel.
7. `src/ui/help.ts` : la fiche tutoriel du bâtiment ; le dessin à la craie (`src/render/toolIcons.ts`, `src/render/cardArt.ts`) s'il faut plus qu'un symbole.
8. Barre de construction : un nouvel **outil** (pas un bâtiment spécial, rangé d'office dans « Calcul ») a son bouton dans `BUTTONS` de `src/ui/buildBar.ts` **et** sa place dans une famille de `src/ui/buildFamilies.ts` (Transport, Production, Calcul, Réglages, Retouche). La barre refuse un outil sans famille. Dans les tests e2e, choisir l'outil avec `pickTool(page, '<outil>')` (la barre peut être repliée en familles).
9. Retirer un objet factice remplacé (`placeholder: true`) si la fiche le prévoit.

Pour les autres genres : `edition`, `passive`, `meta` passent surtout par `src/config/cards.ts` (`PASSIVE_EFFECTS`, `META_EFFECTS` : `extraCards` pour une carte d'offre en plus) et `src/sim/rewards.ts` (`applyCard`). Si l'effet n'est pas visible par le modèle de coût, l'ajouter à la liste des effets non modélisés du simulateur, avec la raison.

**Tests obligatoires** : `compute` (cas limites), ports et empreinte, sauvegarde aller-retour, carte valide (`validateCatalogue`), tirage, et un test de bout en bout si l'objet a une interface propre. Puis :

```bash
npm run lint && npm run typecheck && npm test && npm run build && npm run test:e2e -- --trace off
```

Chromium est déjà installé : ne jamais lancer `playwright install`. Le test `smoke.spec.ts` « draws the hub » échoue parfois au hasard : le relancer seul une fois.

**Captures** (issue 143) : les captures de discussion (pistes, itérations, avant et après) sont prises dans le dossier temporaire de la session, puis **montrées dans la conversation Claude**. Elles ne sont jamais commitées, ni dans `docs/`, ni sur la branche de travail, et la PR n'en contient pas : sa description dit ce qu'elles montrent. Seule l'**image de référence** du rendu retenu entre dans `docs/objets/<id>/`, une par objet au plus, citée dans la fiche, en JPEG qualité 80 et 1 200 px de large au plus (`convert in.png -resize '1200x>' -strip -quality 80 out.jpg`). Pas de GIF.

## 3. Simulation et réglage

```bash
npm run sim -- --object <id>          # état avant réglage, objet ciblé plus les stratégies de base
npm run tune -- <id>                  # propose des valeurs, n'écrit rien
```

- Lire le verdict des **4 critères** (pas indispensable, pas inutile, visible, pas envahissant) pour l'objet, puis les **régressions** des autres objets. Une bascule dans la marge de bruit est « à surveiller » et ne bloque pas.
- Stratégies (PLAN-paliers §5.2) : chaque niveau donne son fil rouge d'office. La référence est `none` (aucun objet). `object:<id>` prend l'objet à chaque offre et rien d'autre, sauf les cartes qu'il exige (abus, critères 1, 3 et 4) ; `once:<id>` le prend une fois, puis rien (utilité, critère 2). `random` et `new` montrent une partie « normale ».
- Le critère 4 (pas envahissant : offert dans au plus 40 % des offres où il est disponible) ne s'applique pas à une carte à `maxPicks`. Le critère 3 (visible) n'est plus qu'un plancher (au moins 50 % des parties avant le niveau repère) : voir `docs/paliers-equilibrage.md` §2.3.
- Les cartes du **socle** (suite du fil rouge : valeur, +, Améliorations, ×, −, ÷, ^, pont, priorités, stockage) ne sont jamais tirées ni jugées, et `npm run tune` les refuse. Un nouvel objet hors fil rouge est toujours jugé.
- Le rapport montre aussi le **rythme des récompenses** (temps entre deux récompenses, cible 3 à 4 min de 11 à 30). Pour comparer d'autres réglages sans toucher au code : `npm run sim -- --paliers "6:1/2;12:1/3,2/3" --quantity-factor 0.6`.
- Si l'effet de l'objet est invisible pour le modèle de coût, l'ajouter à `UNMODELED` (`src/simtools/config.ts`) avec sa raison : son critère 2 devient « n/a ».
- Durées indicatives (les paliers coupent chaque niveau en parties, donc plus de tables de coût) : `sim` 1 à 2 min, `tune` 1 à 3 min (2 min 35 pour le Concaténateur, deux boutons).
- Si le régleur ne trouve rien dans les bornes : ne pas élargir les bornes de soi-même. Expliquer à l'auteur le critère qui échoue et la meilleure valeur trouvée, puis proposer une piste (changer l'effet, la vitesse de base, les bornes) et attendre sa décision.
- Rappeler à chaque fois la limite du modèle : il n'y a pas d'usine simulée ; le réglage est un point de départ, la partie de test de l'auteur tranche.

## 4. Validation par l'auteur

1. Montrer un résumé court : valeurs proposées (avant → après), verdict des critères, régressions, et ce que ça change pour le joueur en clair.
2. **Attendre l'accord explicite.** Ensuite seulement : `npm run tune -- <id> --apply` (n'écrit que `src/config/tuning.json`).
3. Ajouter une ligne à l'historique des simulations de la fiche (date, commande, verdict, valeurs), passer l'état à « réglé », noter les décisions dans la fiche et, si elles concernent le jeu entier, dans `docs/DECISIONS.md`.
4. Relancer les 5 vérifications, commiter (messages conventionnels), pousser, et ouvrir ou mettre à jour la pull request si l'auteur le demande.

## 5. Parties de test

- Proposer à l'auteur une partie de test ciblée (par exemple `?debug=1`, `setLevel(n)` pour atteindre un niveau à paliers, puis forcer l'offre de l'objet avec l'API debug `forceOffer`).
- Noter ses retours dans la fiche (section 9). Un retour qui contredit le modèle prime : ajuster l'objet ou les constantes du modèle, puis relancer la section 3.
- Passer l'état à « validé en jeu » quand l'auteur le confirme.

## Rééquilibrer un objet existant

Lire sa fiche, relancer la section 3, puis la section 4. Ne jamais modifier les valeurs de `tuning.json` à la main : toujours passer par `npm run tune -- <id> --apply` après accord.
