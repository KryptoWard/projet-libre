# Site en ligne

Le site public sert actuellement les pages de `src/`. Nginx et le certificat HTTPS sont configurés sur le VPS. L’API Node, sa base MySQL, l’envoi SMTP et les clés Turnstile sont configurés. L’inscription reste à valider avec un compte de test. Un `git push` ne met donc pas le site à jour automatiquement.

## Mettre à jour les pages

Après le commit et le push, depuis un terminal ouvert à la racine du dépôt, lancer :

```sh
scp -r src vps:/var/www/fight-and-draw/
```

La commande copie les pages, le CSS, le JavaScript et les images. `vps` est l’alias SSH configuré sur le poste de développement. Elle ne publie pas les changements de serveur, de base de données ou de configuration.
