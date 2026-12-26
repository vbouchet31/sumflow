# Plans partagés

Reprise du concept de la proposition 20 (PR 53), réécrite pour la DA « tableau noir ».

## Principe

- **Les plans arrivent avec la carte Copier-coller** ([objets/clipboard.md](objets/clipboard.md)) : avant elle, ni copie, ni boutons, ni entrée de menu, ni import. Les plans des autres parties sont gardés.
- **Chaque copie est un plan.** Le presse-papiers (20 entrées) est la liste des plans.
- **Créer un plan depuis son usine** : outil Sélection, glisser sur une zone, puis « Créer un plan » dans le plateau au-dessus de la barre. Le plan est copié sans passer en mode collage, et la fenêtre « Plans partagés » s'ouvre sur lui, son nom sélectionné, prêt à être remplacé.
- **Nom** : par défaut, la taille et le nombre d'objets (`19×17 · 33 objets`), calculé dans la langue courante tant que le joueur n'a rien tapé. Un nom vide, ou égal au nom par défaut, revient au nom par défaut. 40 caractères au plus.
- **Un plan nommé est gardé** : quand le presse-papiers est plein, le plus ancien plan sans nom part d'abord. Si tous les plus anciens sont nommés, le plus ancien part.
- **Accès** : bouton « Plans » du plateau (dès qu'il y a un plan), ou Menu › « Plans partagés » (même sans plan, pour importer un code).

## Fenêtre « Plans partagés »

Pour chaque plan :

- l'image du plan (dessinée par le moteur du jeu) : un clic ouvre l'aperçu ;
- le nom, modifiable sur place (Entrée ou clic ailleurs pour valider, Échap pour annuler) ;
- taille et nombre d'objets, et ⌫ pour supprimer le plan ;
- le **code**, en lecture seule. Au survol (ou au focus), un bouton **« Copier »** apparaît à droite du champ. Sur écran tactile, il est toujours visible ;
- sous le champ, **« Aperçu »** et **« Coller »** (ferme la fenêtre et passe en mode collage sur ce plan ; l'indice affiche `Plan 2 / 3 · Doubleur de 2`).

En bas, « Coller le code d'un autre joueur » : **Aperçu** (voir le plan avant de l'ajouter) et **Importer** (le plan arrive en haut de la liste).

## Aperçu

Une seconde fenêtre, plus grande, au-dessus de la liste. Le plan y est dessiné par le vrai moteur de rendu, dans un petit monde à part (sans gisements : les extracteurs y sont vides).

- molette (centrée sur le curseur), pincement, double-clic, boutons − / + : zoom (de la moitié du zoom « tout voir » jusqu'à 300 %) ;
- glisser : déplacer (la vue reste sur le plan, à 3 cases près) ;
- « Ajuster » ou `0` : tout le plan ; flèches : déplacer ; Échap ferme l'aperçu seul ;
- « Copier le code » et « Coller ».

## Code

`CHALKFLOW-PLAN:1:` + base64 du JSON compressé (`deflate-raw`), ou `CHALKFLOW-PLAN:0:` + base64 du JSON brut si le navigateur ne compresse pas. Le nom voyage dans le code.

Un code collé n'est jamais pris tel quel : même schéma que les sauvegardes (`validateClip`), taille au plus celle de la plus grande sélection (128), chaque objet dans la boîte du plan, au moins un objet, code de 400 000 caractères au plus et JSON de 4 Mo au plus une fois décompressé.
