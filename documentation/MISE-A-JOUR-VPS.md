# Site en ligne

Le site public sert les pages de `src/`. Nginx, HTTPS, l’API Node, MySQL, SMTP et Turnstile sont configurés. L’inscription et la confirmation par e-mail ont été validées. La connexion par session est en place et reste à confirmer avec un compte réel.

La sauvegarde des pixels, la navigation au clavier, la confirmation avant pose et la diffusion Socket.IO ont été déployées le 30 novembre 2026 : migration appliquée, API mise à jour et pages publiées depuis le dépôt local. Ces changements restent à pousser vers GitHub.

Le workflow `.github/workflows/deploy-site.yml` publie `src/` après un push sur `main`, une fois ces secrets ajoutés dans **Settings > Secrets and variables > Actions** : `FND_DEPLOY_HOST`, `FND_DEPLOY_SSH_KEY` et `FND_DEPLOY_KNOWN_HOSTS`. Le compte `fnd-deploy` envoie les pages par SFTP dans le dossier du site. L’API, les dépendances Node, la base de données et la configuration Nginx ne sont pas publiées par ce workflow.

Le changement de mot de passe dans les paramètres et la réinitialisation demandent la mise à jour de `server/auth.js` et la migration `database/migrations/20261126_create_password_reset_tokens.sql`. La réinitialisation demande aussi `server/mail.js`. L'enregistrement des pixels demande `server/server.js`, `server/murals.js` et la migration `database/migrations/20261130_create_murals_and_mural_pixels.sql`. La boutique serveur, la réserve évolutive, la solidification, les clans et le profil demandent `server/progression.js`, `server/clans.js`, `server/murals.js`, `server/server.js`, `src/public/js/catalog.js` et la migration `database/migrations/20261201_add_progression_store_and_profiles.sql`. La diffusion Socket.IO demande aussi les dépendances Node et le passage WebSocket dans Nginx. Ces éléments sont déployés séparément des pages.

## Déploiement manuel

Depuis un terminal ouvert à la racine du dépôt, lancer :

```sh
scp -r src vps:/var/www/fight-and-draw/
ssh vps 'find /var/www/fight-and-draw/src -type d -exec chmod 755 {} + && find /var/www/fight-and-draw/src -type f -exec chmod 644 {} +'
```

La commande copie les pages, le CSS, le JavaScript et les images. `vps` est l’alias SSH configuré sur le poste de développement. Elle ne publie pas les changements de serveur, de base de données ou de configuration.
