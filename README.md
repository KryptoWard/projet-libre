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

Fight & Draw est un jeu web multijoueur inspiré des Pixel War. Les joueurs posent des pixels pour construire ensemble des fresques. Plusieurs événements seront disponibles au fil du temps.

## Le projet

Le jeu prévoit une grande fresque principale durable et des fresques événementielles plus petites, ouvertes pour une durée limitée. Les événements terminés resteront consultables en archive. Nous prévoyons également la mise en place de trophée, d'une boutique et bien plus encore.

## Documentation

- [Plan du projet](documentation/PLAN-PROJET-FIGHT-AND-DRAW.md)
- [Maquette de l’accueil](documentation/schema_accueil.drawio)
- [Maquette de la fresque sur téléphone](documentation/schema_jeu_mobile.drawio)
- [Maquette de la fresque sur ordinateur](documentation/schema_jeu_pc.drawio)

Les fichiers Draw.io peuvent être ouverts et modifiés avec [diagrams.net](https://app.diagrams.net/).

## Technologies envisagées

Node.js et Socket.IO sont prévus pour le serveur et les échanges en temps réel.

## Arborescence

```text
projet-libre/
├── documentation/
│   ├── PLAN-PROJET-FIGHT-AND-DRAW.md
│   ├── schema_accueil.drawio
│   ├── schema_jeu_mobile.drawio
│   └── schema_jeu_pc.drawio
└── src/
    ├── index.html
    └── public/
        ├── assets/
        ├── css/
        └── js/
```

## Maquettes

### Accueil — ordinateur

![Maquette de l’accueil sur ordinateur](documentation/schema_accueil-Vue-Ordinateur.drawio.png)

### Accueil — téléphone

![Maquette de l’accueil sur téléphone](documentation/schema_accueil-Vue-téléphone.drawio.png)

### Jeu — téléphone

![Maquette du jeu sur téléphone](documentation/schema_jeu_mobile.drawio.png)

### Jeu — ordinateur

![Maquette du jeu sur ordinateur](documentation/schema_jeu_pc.drawio.png)
