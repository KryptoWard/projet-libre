# Analyse de r/place et de Pixel War

*Site regardé le 16 novembre 2026 : [pixelwar.org](https://www.pixelwar.org/)*

Écrit avec Speech-To-Text peut contenir des erreurs /!\

## Source principale : l’article de Reddit sur r/place

Reddit explique comment l’équipe a construit r/place. En 2017, la fresque faisait 1000 × 1000 cases et était dessinée dans un élément Canvas. Les changements étaient envoyés aux joueurs avec des WebSockets. L’état de la fresque était stocké dans Redis sous une forme compacte appelée bitfield ; Cassandra gardait notamment les informations de joueur et le délai entre les poses.

Dans son [retour technique sur r/place 2022](https://www.reddit.com/r/RedditEng/comments/vwv2fl/how-we-built-rplace-2022-backend-part-1-backend/), Reddit explique avoir gardé Redis et les WebSockets, mais revu la diffusion des changements pour supporter plus de monde. Le serveur préparait des images complètes et des images contenant seulement les pixels modifiés, puis envoyait leurs adresses aux joueurs. Cette solution est pensée pour une très grande audience : on n’a pas besoin de la reprendre telle quelle pour notre premier prototype.

Ce que j’en retiens surtout, c’est la séparation des rôles : le navigateur dessine la grille, le serveur vérifie les poses, le stockage garde l’état, et le système temps réel prévient les autres joueurs.

## Pixel War comme exemple actuel

Pixel War reprend le principe d’une grande fresque commune. Le site annonce une grille de 1920 × 1080 pixels, visible par tout le monde et mise à jour en direct. On peut zoomer et se déplacer dans l’image. Sur téléphone, les gestes sont adaptés à l’écran tactile. Le site ajoute aussi des comptes, des équipes, une boutique et des options de personnalisation.

J’ai trouvé intéressant que la page du jeu et la fresque soient au même endroit : on arrive vite sur l’action. Par contre, il y a beaucoup de fonctions autour du jeu. Pour notre première version, on peut garder seulement la grille, les couleurs et la pose d’un pixel.

## Technologies que j’ai pu repérer

Dans les outils du navigateur, les fichiers du site sont rangés dans des dossiers `js` et `css`. Les scripts ont des noms comme `canvas.js`, `auth.js` et `factions.js`, donc les fonctions sont séparées en plusieurs fichiers JavaScript. J’ai aussi vu le domaine `cdn.socket.io` parmi les ressources chargées : le site utilise donc le client Socket.IO pour les échanges en direct.

La page expose deux éléments nommés `pixel-canvas` et `overlay-canvas`. Cela indique que la fresque et une couche par-dessus sont affichées séparément. J’ai également vu un fichier `sw.js` et un bouton pour installer le site : il s’appuie donc sur un service worker pour certaines fonctions d’application web.

Je n’ai pas trouvé de preuve permettant d’identifier leur framework, leur langage serveur ou leur base de données. Les fichiers visibles dans le navigateur ne suffisent pas à confirmer ces choix.

## Ce qu’on peut retenir pour Fight & Draw

Notre grille de 16 × 16 en boutons est pratique pour comprendre les clics et la palette. Pour une fresque beaucoup plus grande, le Canvas pourrait être plus adapté : il permet de dessiner une grande image sans créer un élément HTML pour chaque pixel. On peut terminer le petit prototype actuel, puis comparer les deux méthodes avant de choisir la suite.

L’article ne donne pas une recette à copier : l’architecture de Reddit répondait à un très grand nombre de joueurs. Pour Fight & Draw, Node.js et Socket.IO restent les technologies prévues dans notre projet. On pourra d’abord enregistrer les pixels sur le serveur et les partager entre quelques joueurs, puis voir si des optimisations sont nécessaires.

J’ai aussi regardé un petit projet public nommé PixelWars. Son dépôt indique Deno, WebSockets, Docker et une sauvegarde des pixels dans un fichier binaire. C’est un autre exemple, avec des choix différents des nôtres.

## Sources consultées

- [Reddit — How We Built r/Place](https://redditinc.com/news/how-we-built-rplace) (source principale)
- [Reddit — retour technique sur r/place 2022](https://www.reddit.com/r/RedditEng/comments/vwv2fl/how-we-built-rplace-2022-backend-part-1-backend/)
- [Pixel War — page principale](https://www.pixelwar.org/)
- [Pixel War — présentation du jeu](https://www.pixelwar.org/about.html)
- [Pixel War — aide et commandes](https://www.pixelwar.org/help.html)
- [PixelWars — dépôt public sur GitHub](https://github.com/xecut-me/pixelwars)
