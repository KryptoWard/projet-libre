# Déploiement

## Fonctionnement

Nginx sert les pages depuis `/var/www/fight-and-draw/src` et transmet les requêtes `/api` à Express sur `127.0.0.1:3000`. MySQL conserve les comptes et les jetons de confirmation. Les mails partent par le serveur SMTP défini dans la configuration.

## Installation

Le VPS actuel utilise Ubuntu 24.04, Node.js 20 et MySQL 8.

```sh
sudo apt update
sudo apt install -y git mysql-server nginx
sudo useradd --system --home-dir /opt/fight-and-draw --shell /usr/sbin/nologin fnd
sudo install -d -o fnd -g fnd /opt/fight-and-draw
sudo -u fnd git clone https://github.com/KryptoWard/projet-libre.git /opt/fight-and-draw
sudo -u fnd npm ci --prefix /opt/fight-and-draw
sudo install -d /var/www/fight-and-draw
sudo cp -a /opt/fight-and-draw/src /var/www/fight-and-draw/
```

## Base de données

Le schéma crée la base MySQL `fight_and_draw`, la table des comptes et celle des jetons de confirmation.

```sh
cd /opt/fight-and-draw
sudo mysql < database/schema.sql
sudo mysql
```

Dans MySQL, créer le compte utilisé par l’application :

```sql
CREATE USER 'fight_and_draw_app'@'127.0.0.1' IDENTIFIED BY 'mot-de-passe-à-remplacer';
GRANT SELECT, INSERT, UPDATE, DELETE ON fight_and_draw.* TO 'fight_and_draw_app'@'127.0.0.1';
EXIT;
```

## Configuration

Le service lit `/etc/fight-and-draw.env`. Les noms des variables sont indiqués dans `.env.example`.

- `DB_*` correspond à la base MySQL.
- `TURNSTILE_*` contient les clés du site Cloudflare Turnstile. Le widget doit autoriser `fightanddraw.me` et `www.fightanddraw.me`.
- `SMTP_*` contient les paramètres d’envoi des courriels.
- `PUBLIC_URL` est l’adresse utilisée dans le lien de confirmation, par exemple `https://fightanddraw.me`.
- `HOST` et `PORT` définissent l’adresse locale du serveur ; les valeurs par défaut sont `127.0.0.1` et `3000`.

Les clés Turnstile de `.env.example` sont prévues pour les essais. Le domaine doit avoir ses propres clés pour l’inscription publique.

## Site et HTTPS

Le fichier `deploy/fight-and-draw.service` lance l’API avec systemd. Le fichier `deploy/nginx.conf` sert les pages et transmet les requêtes `/api` à `127.0.0.1:3000`.

```sh
sudo install -m 600 /dev/null /etc/fight-and-draw.env
sudo nano /etc/fight-and-draw.env
sudo cp /opt/fight-and-draw/deploy/fight-and-draw.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now fight-and-draw
sudo cp /opt/fight-and-draw/deploy/nginx.conf /etc/nginx/sites-available/fight-and-draw
sudo ln -s /etc/nginx/sites-available/fight-and-draw /etc/nginx/sites-enabled/fight-and-draw
sudo nginx -t
sudo systemctl reload nginx
```

Dans Cloudflare, `fightanddraw.me` doit pointer vers l’adresse du VPS et `www` vers `fightanddraw.me`. Les enregistrements de messagerie MX et TXT restent en DNS uniquement. Après propagation DNS, Certbot ajoute le certificat HTTPS :

```sh
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d fightanddraw.me -d www.fightanddraw.me
```

Le site peut ensuite utiliser le mode **Full (strict)** de Cloudflare. L’inscription publique dépend d’un certificat valide, de clés Turnstile associées au domaine et d’un serveur SMTP fonctionnel.
