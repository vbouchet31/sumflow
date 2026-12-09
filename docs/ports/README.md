# Entrées et sorties des bâtiments : maquettes (issue 97)

Décision et itérations : issue 97. Implémentation : PR 111 (`render/portMarks.ts`, `docs/DECISIONS.md` « Entrées et sorties : gouttes de craie »).

Maquettes dessinées avec le vrai code de rendu (`drawOperator`, craie, hachures), seul le dessin des ports change. Chaque planche : 9 bâtiments, une mini-usine, trois zooms et les icônes de la barre.

| Fichier                         | Contenu                                                                       |
| ------------------------------- | ----------------------------------------------------------------------------- |
| `01-actuel.jpg`                 | Référence : encoches, teintes, lettres.                                       |
| `02-piste1-seuils.jpg`          | Piste 1 : seuil de craie blanc sur les sorties, fente sombre sur les entrées. |
| `03-piste2-etiquettes.jpg`      | Piste 2 : la lettre est posée sur une goutte qui pointe (première version).   |
| `04-piste3-tenons.jpg`          | Piste 3 : encoche creusée (entrée), bosse (sortie).                           |
| `05-piste4-courant.jpg`         | Piste 4 : tracé de craie des entrées vers le symbole, puis vers les sorties.  |
| `06-piste5-tapis-en-main.jpg`   | Piste 5 : chevrons devant les faces libres, seulement outil Tapis en main.    |
| `07-piste2-iteration-D-E-F.jpg` | Piste 2, sortie sous le symbole (×, −, ^) : variantes D, E, F.                |
| `08-piste2-reglages-E.jpg`      | Variante E : réglages E2, E4, E3.                                             |
| `09-piste2-E4-planche.jpg`      | **Retenue** : piste 2 avec E4, planche complète.                              |
| `10-piste2-E4-en-situation.jpg` | E4 avec tapis branchés, un tapis en erreur, un fantôme, quatre zooms.         |

## Captures du jeu (PR 111)

Dans `captures/`, prises dans le vrai jeu après l'implémentation.

| Fichier                         | Contenu                                                                             |
| ------------------------------- | ----------------------------------------------------------------------------------- |
| `01-usine-avant-apres.jpg`      | Mini-usine branchée, avant et après. Le tapis à gauche du − pousse dans une sortie. |
| `02-batiments-avant-apres.jpg`  | Les bâtiments concernés, avant et après.                                            |
| `03-zooms.jpg`                  | La même usine à ×0,8, ×0,45 et ×0,25.                                               |
| `04-totaliseur-teleporteur.jpg` | Concaténateur, Totaliseur (badge sur le cadre), Téléporteur, avant et après.        |
| `05-fantome.jpg`                | Fantôme du Diviseur pendant la pose.                                                |
| `06-barre.jpg`                  | Icônes de la famille Calcul, puis après un quart de tour.                           |
