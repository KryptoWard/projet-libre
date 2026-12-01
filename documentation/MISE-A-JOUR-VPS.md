# Site en ligne

Le site public sert les pages de `src/`. Nginx, HTTPS, l’API Node, MySQL, SMTP et Turnstile sont configurés. L’inscription et la confirmation par e-mail ont été validées. La connexion par session est en place et reste à confirmer avec un compte réel.

La sauvegarde des pixels, la navigation au clavier et la confirmation avant pose ont été déployées le 30 novembre 2026 : migration appliquée, API mise à jour et pages publiées depuis le dépôt local. Ces changements restent à pousser vers GitHub.

Le workflow `.github/workflows/deploy-site.yml` publie `src/` après un push sur `main`, une fois ces secrets ajoutés dans **Settings > Secrets and variables > Actions** : `FND_DEPLOY_HOST`, `FND_DEPLOY_SSH_KEY` et `FND_DEPLOY_KNOWN_HOSTS`. Le compte `fnd-deploy` est limité à l’écriture des fichiers du site. L’API, la base de données et la configuration du serveur ne sont pas publiées par ce workflow.

Le changement de mot de passe dans les paramètres et la réinitialisation demandent la mise à jour de `server/auth.js` et la migration `database/migrations/20261126_create_password_reset_tokens.sql`. La réinitialisation demande aussi `server/mail.js`. L'enregistrement des pixels demande la mise à jour de `server/server.js` et `server/murals.js`, puis l'application de `database/migrations/20261130_create_murals_and_mural_pixels.sql`. Il faut déployer le serveur et appliquer la migration avant de publier la nouvelle page de fresque.

## Déploiement manuel

Depuis un terminal ouvert à la racine du dépôt, lancer :

```sh
scp -r src vps:/var/www/fight-and-draw/
ssh vps 'find /var/www/fight-and-draw/src -type d -exec chmod 755 {} + && find /var/www/fight-and-draw/src -type f -exec chmod 644 {} +'
```

La commande copie les pages, le CSS, le JavaScript et les images. `vps` est l’alias SSH configuré sur le poste de développement. Elle ne publie pas les changements de serveur, de base de données ou de configuration.
