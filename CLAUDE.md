# Chalkflow : consignes pour Claude

## Captures d'écran (issue 143)

- Les captures de discussion (pistes, itérations, avant et après, preuves pour une PR) se prennent dans le dossier temporaire de la session et se **montrent dans la conversation Claude**. Ne jamais les commiter, ni dans `docs/`, ni sur la branche de travail.
- La description de PR ne contient pas d'image : elle dit en une phrase ce que montrent les captures envoyées dans la conversation.
- Seule l'**image de référence** finale entre dans `docs/` : une par objet au plus, citée dans sa fiche, JPEG qualité 80, 1 200 px de large au plus, pas de GIF. Voir `docs/DECISIONS.md` « Captures d'écran hors du dépôt ».

## Performance du rendu

- **Rien de fixe n'est redessiné à chaque image.** Ce qui se répète sur la carte passe par `drawPicture` (`src/render/pictures.ts`) ; seul ce qui bouge est dessiné en direct.
- **Une animation répétée est une boucle courte**, calculée une fois puis rejouée, décalée selon la position du bâtiment.
- **Les images sont partagées et bornées** : leur clé dépend du type et de l'aspect, jamais de l'identifiant du bâtiment. Tout cache a un budget mémoire.
- **Tout effet a un zoom minimal** (`LOD`) et respecte « Réduire les animations ».
- **Mesurer avant et après** tout changement visuel sur la carte : `npm run build && npm run bench:render` sur `main` puis sur la branche, même machine. Donner les chiffres dans la PR.
- **Ne pas optimiser sans mesure** : une idée évidente peut ne rien rapporter (les chevrons en images, par exemple).
- **Plafond dépassé** (`tests/e2e/render-budget.spec.ts`) : chercher d'abord ce qui est redessiné pour rien. Ne relever un plafond que par choix, en le disant dans la PR. Un nouveau type de bâtiment entre tout seul dans l'usine de mesure (`src/debug/denseScene.ts`).
