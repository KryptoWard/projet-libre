# Plan de conception et de réalisation — Fight & Draw

> Document de travail à compléter avec l’équipe. Les éléments marqués **À décider** ne sont pas des règles déjà validées. Le but est de pouvoir avancer en suivant les étapes, même sans assistance extérieure.

Les graphismes ont été conçu par moi-même sur mermaid, le reste, c'est l'IA qui l'a mis en forme.

## 1. Vision du projet

Fight & Draw est un jeu web multijoueur de Pixel War. Les joueurs choisissent une fresque, sélectionnent une couleur et posent un pixel. Les changements deviennent visibles pour les autres joueurs.

Le jeu proposera plusieurs fresques :

- **Fresque principale** : grande, persistante et destinée à rester ouverte longtemps (peut-être un an ou plus ; durée à décider).
- **Fresques événementielles** : plus petites, ouvertes pour une période définie, puis clôturées et conservées en archive.

### Objectifs de conception

- Comprendre comment jouer dès l’arrivée sur le site.
- Poser un pixel facilement avec une souris ou un écran tactile.
- Voir les changements des autres joueurs sans recharger la page.
- Faire coexister la fresque durable et les événements sans mélanger leurs états.
- Garder un projet assez simple pour être développé et maintenu par l’équipe du cours.

### Hors périmètre du premier prototype

Comptes, classement, équipes, récompenses, chat, boutique et outils complexes de modération peuvent être ajoutés plus tard si le jeu de base le justifie.

## 2. Les décisions à prendre avant de figer les règles

Les réponses peuvent rester provisoires. Notez la date et la raison de chaque décision.

| Sujet | Proposition de départ | Statut |
|---|---|---|
| Taille de la fresque principale | Grande grille, dimensions choisies après un prototype de performance | 4000 x 4000 |
| Durée de la fresque principale | Continue jusqu’à décision de l’équipe ; durée potentielle d’un an ou plus | 1 mois |
| Durée des événements | Événement créé avec une date de début et de fin | 1 semaine |
| Taille des événements | Plus petite que la fresque principale | Décidé comme intention, dimensions à décider |
| Délai entre deux poses | Un délai commun, affiché au joueur | Un stock de X pixels à récupérer chaque minute, donc on peut faire une pause autant qu'on veut. |
| Palette | Palette limitée et identique pour tous sur une fresque | Une palette avec beaucoup de couleurs (3 bleus, 3 jaunes, 3 rouges, etc.). |
| Comptes | Prototype jouable sans compte ; revoir en cas d’abus ou de besoin de fonctions liées au joueur | Compte nécessaire pour stack les jetons/pixels à poser, sinon faut save en session mais chiant si le gars refresh et peut pas stack sur le long terme, donc compte nécessaire + possibilité d'identifier qui a posé le px avec le curseur par-dessus. |
| Fin d’un événement | Bloquer les poses et garder la fresque consultable en archive | Proposition |
| Sauvegarde | Stockage serveur, avec une méthode de sauvegarde adaptée à la taille choisie | À concevoir |

## 3. Parcours du joueur

```mermaid
flowchart TD
    A[Accueil] --> B[Choisir une fresque]
    B --> C{État de la fresque}
    C -->|Ouverte| D[Afficher la grille]
    C -->|À venir| E[Voir la date d'ouverture]
    C -->|Terminée| F[Consulter l'archive]
    D --> G[Choisir une couleur]
    G --> H[Choisir une case]
    H --> I[Confirmer la pose]
    I --> J{Pose autorisée ?}
    J -->|Oui| K[Enregistrer et diffuser le pixel]
    J -->|Non| L[Expliquer le délai ou la règle]
    K --> D
    L --> D
```

### Pages à prévoir

1. **Accueil** : expliquer le jeu en quelques lignes et distinguer fresque principale, événements à venir et événements terminés.
2. **Page d’une fresque** : grille, palette, zoom et déplacement, case sélectionnée, état de connexion et temps avant la prochaine pose.
3. **Page d’information / règles** : fonctionnement, règles de participation et contact ou procédure de signalement si l’équipe en met une en place.
4. **Archive d’événement** : grille consultable et dates de l’événement. Les interactions disponibles après la fin restent à décider.

## 4. Organisation des fresques

Une fresque est une partie indépendante. Elle possède son propre identifiant, son type, sa grille, sa palette, ses dates et son état. Les pixels d’une fresque ne doivent jamais être écrits dans une autre.

```mermaid
flowchart LR
    S[Site Fight & Draw] --> P[Fresque principale]
    S --> E1[Événement A]
    S --> E2[Événement B]
    P --> PG[Grille et pixels P]
    E1 --> G1[Grille et pixels A]
    E2 --> G2[Grille et pixels B]
    E1 -->|date de fin atteinte| A1[Archive A, consultable]
```

### États possibles d’une fresque

```mermaid
stateDiagram-v2
    [*] --> Avenir
    Avenir --> Ouverte: date de début
    Ouverte --> Terminée: date de fin ou clôture par l'équipe
    Terminée --> Archivée: conservée et consultable
```

La fresque principale peut suivre le même modèle sans date de fin automatique. Une clôture manuelle éventuelle devra être une décision explicite de l’équipe.

## 5. Découpage du travail

Chaque étape se termine par un résultat vérifiable. Ne passez à la suivante que lorsque l’équipe peut expliquer ce qui fonctionne et ce qui reste à faire.

### Étape 0 — S’organiser

- Nommer les personnes qui travaillent sur le projet et leurs disponibilités.
- Choisir un endroit partagé pour les tâches et les décisions.
- Vérifier les consignes, la date de remise et les technologies imposées par le cours.
- Lister le matériel disponible (ordinateurs, hébergement, base de données, comptes de test).

**Livrable :** liste des responsables, contraintes du cours, échéances et outils retenus.

### Étape 1 — Valider les règles du jeu

- Choisir les dimensions provisoires et le délai entre poses.
- Définir la palette initiale.
- Décrire ce qui arrive quand une fresque événementielle commence et se termine.
- Décider si une pose nécessite un compte et comment limiter les abus dans la première version.
- Écrire les règles en langage joueur, sans détail technique.

**Livrable :** une page de règles et le tableau de décisions rempli pour les règles indispensables au prototype.

### Étape 2 — Dessiner et tester les écrans

- Faire des croquis papier ou une maquette simple de l’accueil et de la fresque.
- Prévoir ordinateur et téléphone dès la maquette.
- Faire tester le parcours à une personne qui n’a pas participé à la conception.
- Noter les endroits où elle hésite ou ne comprend pas quoi faire.

**Livrable :** maquettes annotées et corrections de navigation.

### Étape 3 — Construire le prototype local

- Afficher une grille de taille limitée.
- Permettre de zoomer, déplacer la vue, choisir une couleur et poser un pixel.
- Rendre le délai visible et empêcher une deuxième pose avant son expiration.
- Vérifier le fonctionnement à la souris et au tactile.

**Livrable :** une personne peut jouer sur un seul navigateur, sans compte et sans connexion en direct.

### Étape 4 — Ajouter le serveur et plusieurs fresques

- Faire vérifier chaque pose par le serveur : fresque existante et ouverte, coordonnées valides, couleur permise, délai écoulé.
- Enregistrer le pixel côté serveur pour qu’il ne dépende pas de la mémoire du navigateur.
- Créer la fresque principale et au moins une fresque événementielle de test.
- Séparer les données de chaque fresque.
- Diffuser une pose acceptée aux autres personnes connectées à la même fresque.

**Livrable :** deux navigateurs voient les mêmes pixels et ne peuvent pas modifier la mauvaise fresque.

### Étape 5 — Ajouter le cycle des événements

- Définir les champs nécessaires : nom, description, dimensions, palette, début, fin et état.
- Afficher les événements à venir, ouverts et terminés.
- Refuser les poses avant l’ouverture et après la fermeture.
- Garder une archive consultable après la clôture.
- Tester les changements de dates et les fuseaux horaires.

**Livrable :** un événement de test passe de « à venir » à « ouvert », puis à « terminé » sans effacer ses pixels.

### Étape 6 — Sauvegarde, stabilité et abus

- Vérifier la sauvegarde et la restauration d’une fresque.
- Limiter les poses côté serveur, même si le navigateur est modifié.
- Gérer la déconnexion, la reconnexion et les messages d’erreur.
- Éviter de télécharger la grille complète à chaque pixel posé.
- Décider qui peut créer, modifier ou clôturer un événement et comment ces droits sont protégés.

**Livrable :** procédure de sauvegarde/restauration et vérifications documentées sur les règles côté serveur.

### Étape 7 — Faire tester et corriger

- Tester le parcours complet avec plusieurs joueurs.
- Tester ordinateur, téléphone, petits écrans et connexion interrompue.
- Vérifier que les couleurs et les contrôles sont lisibles.
- Faire essayer le site sans explication orale et recueillir les blocages.
- Corriger les problèmes qui empêchent de jouer avant d’ajouter des options secondaires.

**Livrable :** liste des problèmes trouvés, priorité, responsable et état de correction.

### Étape 8 — Mise en ligne et suivi

- Choisir l’hébergement et vérifier le coût et les limites avant la mise en ligne.
- Préparer une version de démonstration et une procédure de retour à la version précédente.
- Vérifier le site sur le serveur réel avec plusieurs navigateurs.
- Noter qui surveille les erreurs et comment relancer le service si nécessaire.
- Décider après les premiers retours quelles fonctions valent la peine d’être ajoutées.

**Livrable :** site accessible, procédure de publication et liste des améliorations futures.

## 6. Vue technique indicative

Le README mentionne Node.js et Socket.IO. Ils peuvent servir pour un serveur web et la diffusion des pixels en direct, sous réserve des contraintes du cours. Il faut choisir le stockage après avoir fixé les dimensions et estimé le volume : une grille événementielle et une fresque très grande n’ont pas nécessairement les mêmes besoins.

```mermaid
flowchart LR
    J[Navigateur du joueur] -->|choix et pose| S[Serveur du jeu]
    S -->|valide les règles| S
    S -->|lit et écrit| DB[(Stockage persistant)]
    S -->|diffuse les pixels acceptés| J
    A[Interface équipe] -->|créer ou gérer un événement| S
```

Règle de conception : le navigateur peut afficher et demander une action, mais il ne décide pas seul qu’une pose est valide.

### Données minimales à prévoir

- **Fresque** : identifiant, nom, type (principale ou événement), largeur, hauteur, palette, dates, état.
- **Pixel** : fresque, coordonnées, couleur, date de pose.
- **Délai de pose** : information nécessaire pour faire respecter la règle choisie. Le choix d’un identifiant de joueur ou d’une autre méthode dépendra de la décision sur les comptes.

Les noms exacts, le format de stockage et les index sont des choix d’implémentation à faire une fois les règles et volumes estimés.

## 7. Critères d’acceptation du premier jeu jouable

- Un nouveau joueur trouve une fresque ouverte et comprend comment poser un pixel.
- La pose est visible sur un autre navigateur sans rechargement manuel.
- Une pose interdite est refusée par le serveur et expliquée clairement.
- Les pixels restent présents après un redémarrage du serveur.
- La fresque principale et une fresque événementielle gardent des pixels distincts.
- Une fresque événementielle terminée refuse les poses et reste consultable.
- Le parcours essentiel est utilisable sur téléphone et ordinateur.

## 8. Organisation de l’équipe

Pour chaque tâche, inscrivez un responsable, une personne qui relit si possible, une date cible et la preuve que c’est terminé. Une seule personne peut porter plusieurs rôles.

| Domaine | Responsable | État / notes |
|---|---|---|
| Règles du jeu et décisions | À compléter | |
| Maquettes et interface | À compléter | |
| Grille et interactions navigateur | À compléter | |
| Serveur, stockage et temps réel | À compléter | |
| Tests joueurs et accessibilité | À compléter | |
| Hébergement et publication | À compléter | |

## 9. Journal des décisions

| Date | Décision | Raison | Personnes concernées |
|---|---|---|---|
| À compléter | | | |