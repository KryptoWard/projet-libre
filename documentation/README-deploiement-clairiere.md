# Déployer les fresques événement

La Clairière des lucioles ouvre le **6 décembre 2026 à 18 h, heure de l’Est** (**23 h UTC**). Traversée aventureuse ouvre le même jour à **15 h, heure de l’Est** (**20 h UTC**). Les deux fresques se ferment après une semaine et restent visibles en archive.

Sur Traversée aventureuse, une bombe apparaît toutes les cinq minutes. Elle ajoute cinq pixels à la réserve du premier joueur qui la récupère dans les trente secondes. Le repère de chaque fresque peut être affiché ou masqué dans les commandes.

## Fichiers concernés

| Partie | Fichiers |
| --- | --- |
| API | `server/murals.js`, `src/public/js/catalog.js` |
| Pages et styles | `src/accueil.html`, `src/event.html`, `src/event2.html`, `src/public/css/event-forest.css` |
| Images et scripts | `src/public/assets/`, `src/public/js/main.js` |
| Base de données | `database/migrations/20261205_add_ocean_event_and_pickups.sql`, `database/schema.sql` |

Le workflow GitHub publie les fichiers de `src/`. Il ne met pas à jour l’API ni la base de données. La version de l’API utilise aussi les migrations de progression, de modération et de clans déjà présentes sur le VPS.

## Publication

Depuis PowerShell, à la racine du projet, envoyer les fichiers de l’API et de la migration :

```powershell
scp "D:\Téléchargement\projet-libre\server\murals.js" "D:\Téléchargement\projet-libre\src\public\js\catalog.js" "D:\Téléchargement\projet-libre\database\migrations\20261205_add_ocean_event_and_pickups.sql" vps:/tmp/
```

Sur le VPS, sauvegarder les fichiers API, appliquer la migration, puis installer les nouvelles versions :

```bash
sudo systemctl stop fight-and-draw
sudo mysqldump fight_and_draw > /tmp/fight-and-draw-before-ocean.sql
sudo cp -a /opt/fight-and-draw/server/murals.js /opt/fight-and-draw/server/murals.js.bak
sudo cp -a /opt/fight-and-draw/src/public/js/catalog.js /opt/fight-and-draw/src/public/js/catalog.js.bak
sudo mysql < /tmp/20261205_add_ocean_event_and_pickups.sql
sudo cp /tmp/murals.js /opt/fight-and-draw/server/murals.js
sudo cp /tmp/catalog.js /opt/fight-and-draw/src/public/js/catalog.js
sudo systemctl start fight-and-draw
```

Publier ensuite `src/` sur le site avec le workflow GitHub. Redémarrer l’API après une nouvelle copie de ses fichiers.

## Vérifier les horaires

```bash
sudo systemctl is-active fight-and-draw
curl -fsS https://fightanddraw.me/api/murals/forest/status
curl -fsS https://fightanddraw.me/api/murals/traversee-aventureuse/status
```

Les deux réponses doivent contenir `opensAt`, `closesAt`, `isScheduled`, `isOpen` et `isEnded`. Une réponse HTTP 500 peut indiquer que l’API ou la migration de la base n’est pas à jour. Le déploiement des pages seules ne suffit pas.
