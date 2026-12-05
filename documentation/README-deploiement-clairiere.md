# Déployer La Clairière des lucioles (le premier évent)

L’événement ouvre le **dimanche 6 décembre 2026 à 18 h, heure de l’Est**, soit **23 h UTC**. Le compte à rebours s’affiche sur l’accueil et sur la page événement. Le serveur refuse les poses avant cette heure. L’ouverture est automatique, avec `murals.is_open = 1` pour la fresque `forest`. Le pack **Forêt & Minéraux II** est visible en boutique et reste indisponible à l’achat.

## Fichiers de la livraison

| Destination | Fichiers |
| --- | --- |
| API Node | `server/murals.js`, `server/progression.js`, `src/public/js/catalog.js` |
| Site public | `src/accueil.html`, `src/event.html`, `src/index.html`, `src/inventory.html`, `src/store.html` |
| JavaScript public | `src/public/js/catalog.js`, `src/public/js/main.js`, `src/public/js/store.js` |
| Feuilles de style | `src/public/css/style.css`, `src/public/css/event-forest.css` |
| Base de données | `database/migrations/20261205_add_forest_mural.sql`, `database/schema.sql` |
| Passation | `documentation/README-deploiement-clairiere.md` |

Inclure aussi le SVG existant `src/public/assets/fresque-evenement.svg`, utilisé par la carte d’accueil. Ce fichier et `src/public/css/event-forest.css` étaient non suivis dans le dépôt local. Plusieurs des fichiers du tableau contiennent aussi des modifications de modération ou de clan qui existaient avant ce travail. Vérifier le diff avant de constituer le commit de livraison.

## Ordre de publication

1. Préparer les fichiers sur le VPS et sauvegarder la base ainsi que les fichiers actifs à remplacer. Vérifier les prérequis des versions locales de `server/murals.js` et `server/progression.js`. Elles utilisent `mural_pixels.version`, `moderation_actions`, `clans.tag` et `user_progression.use_clan_tag`. Si ces éléments manquent, vérifier l’état des migrations de modération et de tags de clan avant d’installer ces versions. Les migrations concernées figurent dans `database/migrations/`.
2. Sur le VPS, pendant la bascule, arrêter momentanément le service Node pour appliquer la migration et installer la nouvelle API ensemble. Le service utilise `/opt/fight-and-draw`. Depuis le répertoire qui contient la livraison, appliquer la migration ci-dessous. Elle ajoute la colonne de planification, crée `forest` si nécessaire et complète son horaire s’il manque. Le fichier `database/schema.sql` sert à l’installation d’une base neuve.

   ```bash
   sudo systemctl stop fight-and-draw
   sudo mysql < database/migrations/20261205_add_forest_mural.sql
   ```

3. Installer les trois fichiers API aux chemins du tableau sous `/opt/fight-and-draw`, puis lancer `sudo systemctl start fight-and-draw`. Le catalogue doit être copié aussi côté API, car le serveur s’en sert pour les achats et pour autoriser les couleurs.
4. Publier les fichiers web sous `/var/www/fight-and-draw/src`. Si la publication passe par un push sur `main`, le workflow `deploy-site.yml` copie `src/`. Programmer ce push après le redémarrage de l’API.

## Vérifications

```bash
sudo systemctl is-active fight-and-draw
curl -fsS https://fightanddraw.me/api/murals/forest/status
curl -fsS https://fightanddraw.me/api/murals/main/status
```

- Avant 18 h, `forest` doit renvoyer `opensAt: "2026-12-06T23:00:00Z"`, `isScheduled: true` et `isOpen: false`. Vérifier le compteur sur l’accueil et sur la page événement. Avec un compte connecté, le bouton de pose doit être désactivé.
- Après 18 h, `forest` doit renvoyer `isScheduled: false` et `isOpen: true`. Vérifier l’ouverture sur une page déjà affichée et l’arrivée d’un pixel sur un deuxième navigateur. Recharger pour confirmer la sauvegarde. La fresque principale doit toujours s’ouvrir et conserver ses propres pixels.
- Si le déploiement échoue, restaurer les fichiers sauvegardés et redémarrer le service. Pour garder la fresque événement fermée pendant une correction, régler `is_open = 0` pour `forest`. La colonne d’horaire et les pixels existants peuvent rester en place.
