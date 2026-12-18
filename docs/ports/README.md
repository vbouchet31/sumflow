# Entrées et sorties des bâtiments : maquettes (issue 97)

Décision et itérations : issue 97. Implémentation : PR 111 (`render/portMarks.ts`, `docs/DECISIONS.md` « Entrées et sorties : gouttes de craie »).

Image de référence (jeu réel, après l'implémentation) : [`captures/01-usine-avant-apres.jpg`](captures/01-usine-avant-apres.jpg) (mini-usine branchée, avant et après ; le tapis à gauche du − pousse dans une sortie).

Les maquettes et les autres captures ont été retirées du dépôt (issue 143). Elles étaient dessinées avec le vrai code de rendu (`drawOperator`, craie, hachures), seul le dessin des ports changeait. Chaque planche montrait 9 bâtiments, une mini-usine, trois zooms et les icônes de la barre.

| Maquette retirée              | Contenu                                                                                                                    |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `01-actuel`                   | Référence : encoches, teintes, lettres.                                                                                    |
| `02-piste1-seuils`            | Piste 1 : seuil de craie blanc sur les sorties, fente sombre sur les entrées.                                              |
| `03-piste2-etiquettes`        | Piste 2 : la lettre est posée sur une goutte qui pointe (première version).                                                |
| `04-piste3-tenons`            | Piste 3 : encoche creusée (entrée), bosse (sortie).                                                                        |
| `05-piste4-courant`           | Piste 4 : tracé de craie des entrées vers le symbole, puis vers les sorties.                                               |
| `06-piste5-tapis-en-main`     | Piste 5 : chevrons devant les faces libres, seulement outil Tapis en main.                                                 |
| `07-piste2-iteration-D-E-F`   | Piste 2, sortie sous le symbole (×, −, ^) : variantes D, E, F.                                                             |
| `08-piste2-reglages-E`        | Variante E : réglages E2, E4, E3.                                                                                          |
| `09-piste2-E4-planche`        | **Retenue** : piste 2 avec E4, planche complète.                                                                           |
| `10-piste2-E4-en-situation`   | E4 avec tapis branchés, un tapis en erreur, un fantôme, quatre zooms.                                                      |
| `captures/02` à `captures/06` | Bâtiments, zooms (×0,8, ×0,45, ×0,25), Totaliseur et Téléporteur, fantôme du Diviseur, icônes de la barre, avant et après. |
