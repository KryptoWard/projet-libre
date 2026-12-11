<p align="center">
  <a href="https://nodejs.org/en/">
    <img src="https://img.shields.io/badge/Node.js-20%2B-green?logo=node.js&logoColor=white" alt="Node.js 20+" />
  </a>
  <a href="https://www.npmjs.com/">
    <img src="https://img.shields.io/badge/npm-v10-red?logo=npm&logoColor=white" alt="npm v10" />
  </a>
  <a href="https://socket.io/">
    <img src="https://img.shields.io/badge/Socket.IO-v4-black?logo=socket.io&logoColor=white" alt="Socket.IO" />
  </a>
</p>

# Fight & Draw

Fight & Draw est un jeu web multijoueur inspiré des Pixel War. Les joueurs posent des pixels pour construire ensemble des fresques. Plusieurs évènements seront disponibles au fil du temps.

## Le projet

Le site contient une fresque principale durable et des fresques évènementielles plus petites, ouvertes pendant une durée limitée. Nous avons mis dans ce site Web une boutique, des trophées, un tutoriel, une archive des évènements, des clans et un classement des joueurs ayant posés le plus de pixels.

### La répartition du travail

Une partie des commits est réalisée par Gabriel car il est le propriétaire du serveur qui héberge le site, et il a géré les corrections de bugs et conflits entre plusieurs commits/push pour rétablir les bons fichiers sur le serveur. Cela peut expliquer la différence de commits entre lui et le reste du groupe de travail.
Dans la globalité :
Louis - Frontend
Paul - Frontend et Backend
Gabriel - Backend
## Documentation

- [Plan du projet](documentation/PLAN-PROJET-FIGHT-AND-DRAW.md)
- [Analyse de Pixel War](documentation/analyse-pixelwar.md)
- [Installation et déploiement](documentation/DEPLOIEMENT-VPS.md)
- [État du site et mise à jour](documentation/MISE-A-JOUR-VPS.md)
- [Maquette de l’accueil](documentation/schema_accueil.drawio)
- [Maquette de la fresque sur téléphone](documentation/schema_jeu_mobile.drawio)
- [Maquette de la fresque sur ordinateur](documentation/schema_jeu_pc.drawio)

Les fichiers Draw.io peuvent être ouverts et modifiés avec [diagrams.net](https://app.diagrams.net/).

## Technologies

Les pages sont réalisées en HTML, CSS et JavaScript. Le serveur Node.js utilise Express et MySQL pour l’inscription et la confirmation des adresses e-mail. Nodemailer envoie les courriels et Cloudflare Turnstile vérifie les inscriptions. Socket.IO est prévu pour les échanges de pixels en direct.

À l’inscription, le serveur vérifie le captcha, enregistre le compte et envoie un lien de confirmation. Le jeton est stocké sous forme de hash et sert à activer le compte depuis la page de vérification.

## Arborescence

```text
projet-libre/
├── .env.example
├── database/
│   └── schema.sql
├── deploy/
│   ├── fight-and-draw.service
│   └── nginx.conf
├── documentation/
├── server/
│   ├── auth.js
│   ├── clans.js
│   ├── announcements.js
│   ├── chat-filter.js
│   ├── moderation.js
│   ├── rooms.js
│   ├── contact.js
│   ├── db.js
│   ├── mail.js
│   ├── murals.js
│   ├── progression.js
│   ├── server.js
│   ├── usability-test-mode
│   └── turnstile.js
├── package.json
├── package-lock.json
└── src/
|   ├── index.html
|   ├── accueil.html
|   ├── achievement.html
|   ├── archives.html
|   ├── avenir.html
|   ├── connection.html
|   ├── contact.html
|   ├── createroom.html
|   ├── equipe.html
|   ├── event.html
|   ├── inventory.html
|   ├── joinroom.html
|   ├── mentions-legales.html
|   ├── news.html
|   ├── parametres.html
|   ├── ranking.html
|   ├── reset-password.html
|   ├── store.html
|   ├── tuto.html
|   ├── verification.html
|   ├── createroom.html
|   ├── 404.html
|   └── public/
|      ├── assets/
|      ├── fonts/
|      ├── css/
│          ├── arcade-404.css
│          ├── arcade-pupitre.css
│          ├── coffres-pirate.css
│          ├── event-forest.css
│          ├── pixel.grid.css
│          ├── rooms.css
│          ├── usability-test.css
|          └── style.css
|      └── js/
│          ├── catalog.js
│          ├── clans.js
│          ├── connection.js
│          ├── contact.js
│          ├── inventory.js
│          ├── main.js
│          ├── parametres.js
│          ├── reset-password.js
│          ├── store.js
│          ├── achievements.js
│          ├── arcade-404
│          ├── arcade-games.js
│          ├── arcade-pupitre.js
│          ├── store.js
│          ├── archives.js
│          ├── coffre-pirate.js
│          ├── coffres-récompense.js
│          ├── moderation.js
│          ├── news.js
│          ├── ranking.js
│          ├── rooms.js
│          ├── tuto.js
│          ├── usability-test.js
│          ├── usability-tracker.js
│          └── verification.js
```

## Maquettes

### Accueil — ordinateur

![Maquette de l’accueil sur ordinateur](documentation/schema_accueil-Vue-ordinateur.drawio.png)

### Accueil — téléphone

![Maquette de l’accueil sur téléphone](documentation/schema_accueil-Vue-téléphone.drawio.png)

### Jeu — téléphone

![Maquette du jeu sur téléphone](documentation/schema_jeu_mobile.drawio.png)

### Jeu — ordinateur

![Maquette du jeu sur ordinateur](documentation/schema_jeu_pc.drawio.png)
