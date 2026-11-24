# Plan de conception et de réalisation — Fight & Draw

> Document de travail à compléter avec l’équipe. Les éléments marqués **À décider** ne sont pas des règles déjà validées. Le but est de pouvoir avancer en suivant les étapes, même sans assistance extérieure.

Les graphismes ont été conçu par moi-même sur mermaid, le reste, c'est l'IA qui l'a mis en forme.

## 1. Vision du projet

Fight & Draw est un jeu web multijoueur de Pixel War. Les joueurs choisissent une fresque, sélectionnent une couleur et posent un pixel. Les changements deviennent visibles pour les autres joueurs.

Le jeu proposera plusieurs fresques :

- **Fresque principale** : grille de 4000 × 4000, prévue pour durer un mois.
- **Fresques événementielles** : plus petites que la fresque principale et prévues pour durer une semaine. La consultation après la fin reste à confirmer.

### Objectifs de conception

- Comprendre comment jouer dès l’arrivée sur le site.
- Poser un pixel facilement avec une souris ou un écran tactile.
- Voir les changements des autres joueurs sans recharger la page.
- Faire coexister la fresque durable et les événements sans mélanger leurs états.
- Garder un projet assez simple pour être développé et maintenu par l’équipe du cours.

### Hors périmètre du premier prototype

Classement, équipes, récompenses, chat, boutique et outils complexes de modération peuvent être ajoutés plus tard si le jeu de base le justifie. Les comptes sont nécessaires pour conserver le stock de pixels et identifier les auteurs.

- Les joueurs qui créeront leurs salons devront acheter un accès dans la boutique.
- Les nouveautés et annonces doivent défiler vers la gauche comme si on était sur un site de bourse.

## 2. Les décisions à prendre avant de figer les règles

Les réponses peuvent rester provisoires. Notez la date et la raison de chaque décision.

| Sujet | Proposition de départ | Statut |
|---|---|---|
| Taille de la fresque principale | Grande grille, dimensions choisies après un prototype de performance | 4000 × 4000 |
| Durée de la fresque principale | Continue jusqu’à décision de l’équipe ; durée potentielle d’un an ou plus | 1 mois |
| Durée des événements | Événement créé avec une date de début et de fin | 1 semaine |
| Taille des événements | Plus petite que la fresque principale | Décidé comme intention, dimensions à décider |
| Stock de pixels | Un stock qui se recharge à un rythme commun et visible | Valeurs par défaut : 50 pixels au départ, +10 pixels par minute, maximum 50. Une pose consomme 1 pixel. Les réglages du stock pourront varier selon la fresque. |
| Palette | Palette limitée et identique pour tous sur une fresque | Beaucoup de couleurs, avec plusieurs nuances par couleur (par exemple trois bleus, trois jaunes et trois rouges). Le nombre exact reste à fixer. |
| Comptes | Prototype jouable sans compte ; revoir en cas d’abus ou de besoin de fonctions liées au joueur | Un compte est nécessaire pour conserver le stock de pixels et associer les pixels posés à leur auteur. On pourra voir l’auteur en survolant un pixel. |
| Fin d’un événement | Bloquer les poses et garder la fresque consultable en archive | Proposition à confirmer |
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
    J -->|Non| L[Expliquer le manque de stock ou la règle]
    K --> D
    L --> D
```

### Pages à prévoir

1. **Accueil** : expliquer le jeu en quelques lignes et distinguer fresque principale, événements à venir et événements terminés.
2. **Page d’une fresque** : grille, palette, zoom et déplacement, case sélectionnée, état de connexion et temps avant la prochaine pose.
3. **Page d’information / règles** : fonctionnement, règles de participation et contact ou procédure de signalement si l’équipe en met une en place.
4. **Archive d’événement** : si la proposition est confirmée, garder la grille consultable avec les dates de l’événement.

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

- Définir les valeurs par défaut du stock et confirmer les réglages qui pourront varier selon la fresque.
- Définir la palette initiale.
- Décrire ce qui arrive quand une fresque événementielle commence et se termine.
- Définir les informations nécessaires pour créer un compte et afficher l’auteur d’un pixel.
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
- Afficher le stock restant et sa recharge, puis empêcher une pose quand le stock est vide.
- Vérifier le fonctionnement à la souris et au tactile.

**Livrable :** on peut essayer les interactions sur un navigateur. Le prototype peut simuler un compte et le stock ; le jeu connecté devra sauvegarder ces données sur le serveur.

### Étape 4 — Ajouter le serveur et plusieurs fresques

- Faire vérifier chaque pose par le serveur : compte connecté, fresque existante et ouverte, coordonnées valides, couleur permise et stock suffisant.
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
- **Compte joueur** : identifiant permettant de conserver le stock et de retrouver l’auteur d’un pixel.
- **Stock de pixels** : quantité disponible, limite maximale et recharge par minute. Par défaut : départ à 50, recharge de 10 par minute, limite à 50 ; les réglages peuvent varier selon la fresque.

Les noms exacts, le format de stockage et les index sont des choix d’implémentation à faire une fois les règles et volumes estimés.

## 7. Critères d’acceptation du premier jeu jouable

- Un nouveau joueur trouve une fresque ouverte et comprend comment poser un pixel.
- Un joueur connecté conserve son stock après avoir quitté puis retrouvé le site.
- L’auteur d’un pixel peut être identifié en le survolant.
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

## 10. Documentation utile

- [Node.js](https://nodejs.org/en/)
- [Captcha Cloudflare](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)