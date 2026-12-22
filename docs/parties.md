# Mes parties

Une sauvegarde par graine et par jeu de règles (issue 156, étape 1 des parties à thème, issue 155).

## Pour le joueur

- **Menu › « Mes parties »** : la partie en cours d'abord, puis les autres, la dernière jouée en tête. Nom (le texte tapé comme graine, ou son nombre), niveau, temps de jeu, date de la dernière sauvegarde.
- **Reprendre** : la partie en cours est sauvegardée, puis l'autre s'ouvre.
- **Recommencer** et **Supprimer** : demandent confirmation, le focus est sur « Annuler ». Supprimer la partie en cours ouvre la plus récente des autres, ou une nouvelle.
- **Nouvelle partie** : si la graine est déjà jouée, le menu propose de la reprendre ou de la recommencer.
- **Importer** : le fichier devient une partie de la liste. Si sa graine est déjà jouée, le menu demande avant de remplacer.
- **Lien `?seed=`** : ouvre la partie de cette graine, ou la crée. Les autres ne bougent pas.
- **Plans et fiches d'aide déjà vues** : communs à toutes les parties.

## Stockage (`src/save/library.ts`)

| Clé `localStorage`    | Contenu                                                               |
| --------------------- | --------------------------------------------------------------------- |
| `chalkflow.game.<id>` | la sauvegarde, sans les plans ni les fiches vues                      |
| `chalkflow.meta.<id>` | ce que la liste affiche (nom, niveau, temps de jeu, date)             |
| `chalkflow.shared`    | les plans et les fiches vues                                          |
| `chalkflow.current`   | la dernière partie jouée (aussi dans `sessionStorage`, pour l'onglet) |

- **`<id>` est la graine de 32 bits.** `Chalkflow`, `chalkflow` et le nombre qu'ils donnent sont la même carte, donc la même partie. Les règles d'un thème s'y ajoutent, dans leur écriture unique (`<graine>::<règles>`, [`themes.md`](themes.md)).
- **Ancienne sauvegarde unique** (`chalkflow.save.v1`) : reprise au premier lancement comme première partie de la liste.
- **Place** : la sauvegarde de fermeture n'est pas compressée (issue 133). Changer de partie écrit une version compressée, et chaque lancement compresse les parties restées en clair.
- **Deux onglets** : chacun garde sa partie au rechargement. La même partie ouverte dans deux onglets reste à éviter : le dernier qui sauvegarde l'emporte.
