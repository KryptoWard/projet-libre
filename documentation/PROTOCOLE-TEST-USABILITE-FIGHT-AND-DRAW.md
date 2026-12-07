# Fiche de test d’utilisabilité — Fight & Draw

**État :** préparation; aucun résultat participant n’a encore été recueilli.  
**Équipe :** [à compléter] · **Cours :** [à compléter] · **Date :** [à compléter]

Ce protocole adapte la grille de test du projet au compteur installé sur le site. Il garde trois tâches : poser un pixel, acheter et équiper un objet, puis rejoindre un clan et envoyer un message.

## Objectif et limites

Vérifier si une personne qui découvre Fight & Draw peut accomplir ces trois actions, comprendre les retours du site et le faire sans aide directe. Observer l’efficacité, l’efficience, la satisfaction et les premières difficultés d’apprentissage.

Le compte est créé et connecté avant la séance. Le test ne mesure donc pas l’inscription, la connexion ni la confirmation d’adresse courriel. Le test doit utiliser une instance locale et une base réservée aux essais, jamais une fresque ou une base de production.

Pour un petit groupe, rapporter les nombres bruts (« 3 personnes sur 5 »), sans généraliser à toutes les personnes utilisatrices. Ne pas remplir les résultats avant d’avoir observé les séances.

## Préparer une séance

### Participants et rôles

- Viser cinq personnes qui ne font pas partie de l’équipe et connaissent peu le site.
- Attribuer un code anonyme : P1, P2, P3… Ne pas écrire de nom ou d’adresse dans la grille.
- Une personne modère et lit les scénarios; une autre observe et note les comportements. Si vous êtes seul, noter les faits juste après chaque tâche.
- Noter l’appareil, le navigateur, la taille d’écran approximative et le mode de saisie utilisé.

### Préparer le site

1. Configurer la base locale de développement dans le fichier `.env`.
2. Dans PowerShell, à la racine du projet, démarrer le serveur ainsi :

   ```powershell
   $env:NODE_ENV = "development"
   $env:HOST = "127.0.0.1"
   $env:ENABLE_USABILITY_TEST_TOOLS = "true"
   npm run dev
   ```

3. Ouvrir `http://localhost:3000/usability-test.html` sur le poste de test, de préférence dans un profil de navigateur dédié ou privé. La session active de ce profil sera remplacée par celle du compte de test. Autoriser les fenêtres contextuelles pour `localhost`.
4. Avant chaque personne, préparer dans la base locale un clan existant que le compte pourra rejoindre. S’il n’y en a pas, la tâche 3 n’est pas administrable et ne doit pas être comptée comme un échec participant.
5. Préparer une zone restaurable de la fresque principale. Garder la même zone, la même version du site et les mêmes données visibles pour chaque personne.
6. Faire un pilote qui ne compte pas dans les résultats. Vérifier la connexion, la boutique, le clan, les scénarios et le temps prévu.

Les outils de compte sont bloqués hors du développement sur `localhost` ou `127.0.0.1`. Chaque compte créé reçoit un pseudo aléatoire, 10 000 pièces et 50 pixels, sans vraie adresse ni envoi de courriel. Les comptes, pixels et messages restent dans la base locale jusqu’à son nettoyage; effacer le CSV ne les supprime pas.

### Consentement et confidentialité

Lire le même texte à chaque séance :

> Merci de participer. Nous testons le site, pas vous. Il n’y a pas de bonne ou de mauvaise façon de faire. Pendant les tâches, dites à voix haute ce que vous cherchez et ce que vous comprenez. Nous prendrons des notes sans vous guider. Vous pouvez arrêter à tout moment. Nous utiliserons un code anonyme dans notre rapport. Est-ce clair et souhaitez-vous commencer ?

Expliquer que le compteur relève les clics/appuis tactiles, la durée et les noms des pages distinctes. Il ne relève pas le texte saisi ni les interactions au clavier. Le CSV reste dans le navigateur jusqu’à son export ou son effacement. L’application traite normalement les actions de jeu; le message de la tâche 3 peut donc rester dans la base locale de test. Demander un accord séparé avant tout enregistrement audio ou vidéo et proposer de participer sans enregistrement.

## Scénarios et critères de réussite

Lire l’objectif sans nommer les pages, les boutons ou l’ordre des actions. Répéter la consigne à l’identique si nécessaire. Ne pas montrer comment faire.

### T1 — Poser un pixel

**Départ :** accueil, avec le compte de test déjà connecté.  
**À lire :** « Tu découvres Fight & Draw et tu veux contribuer à la fresque principale. Pose un pixel bleu dans la zone qui t’est réservée et dis-nous quand tu penses avoir terminé. »

**Réussite :** un pixel bleu est posé dans la zone prévue et la personne comprend le retour affiché.  
**À observer :** découverte de la fresque, choix de la couleur et de la case, confirmation, stock, erreurs et hésitations.  
**Limite :** 3 minutes en séance complète; environ 1 minute pour la démonstration du cours.

### T2 — Acheter et équiper un objet

**Départ :** accueil, même compte de test.  
**À lire :** « Tu veux personnaliser ton profil. Choisis un élément de personnalisation qui te plaît, achète-le et équipe-le. Dis-nous quand tu penses avoir terminé. »

**Réussite :** un objet admissible est acheté puis apparaît comme équipé dans le site ou l’inventaire.  
**À observer :** compréhension du prix et du solde, distinction entre achat et équipement, confirmation et retours en arrière.  
**Limite :** 3 minutes en séance complète; environ 1 minute pour la démonstration.

### T3 — Rejoindre un clan et envoyer un message

**Départ :** accueil; un clan de test ouvert est disponible.  
**À lire :** « Tu veux jouer avec d’autres personnes. Rejoins un clan disponible et envoie un court message neutre dans sa messagerie. »

**Réussite :** la personne rejoint le clan préparé, ouvre sa messagerie et envoie un message sans donnée personnelle.  
**À observer :** découverte du répertoire, compréhension du choix de clan, confirmation de l’adhésion et envoi du message.  
**Limite :** 3 minutes en séance complète; environ 1 minute pour la démonstration.

## Utiliser le compteur du site

1. Sur `usability-test.html`, saisir le code anonyme (par exemple P1), puis créer le compte. Le site s’ouvre connecté dans une fenêtre participante.
2. Juste avant de lire chaque scénario, démarrer la tâche correspondante dans la fenêtre de contrôle. Arrêter le relevé dès que la personne a terminé, abandonné ou atteint la limite.
3. Après chaque tâche, noter le résultat observé, les erreurs, les demandes d’aide et la note SEQ. Réinitialiser le compte ou l’environnement avant la séance suivante selon le plan de l’équipe.
4. Exporter le CSV après les séances et l’associer aux notes par code participant. Effacer les relevés locaux lorsque la copie nécessaire est conservée.

Le compteur enregistre, pour chaque tâche, le nombre de clics/appuis tactiles, la durée arrondie à la seconde et les pages distinctes visitées. Il ne compte pas les interactions au clavier, les défilements ou les erreurs; l’observateur les note séparément. Il ne collecte ni le contenu des champs ni les messages. Les données de mesure sont gardées dans le stockage local du navigateur et transmises à la fenêtre de contrôle seulement; aucun événement de suivi n’est envoyé à une API.

## Mesures et grille d’observation

### Efficacité

Classer chaque tâche dans une seule catégorie :

| Résultat | Définition |
|---|---|
| Réussite sans aide | Objectif atteint correctement sans indication directe. |
| Réussite avec difficulté | Objectif atteint sans aide directe, après hésitation, détour ou erreur. |
| Réussite avec aide | Objectif atteint après une indication qui révèle une destination ou une action. |
| Échec | Objectif incorrect ou non atteint avant la limite. |
| Abandon | La personne renonce ou arrête la tâche. |
| Incident technique | L’environnement empêche la tâche; le rapporter séparément, sans le compter comme échec d’utilisabilité. |

Une relance neutre (« Qu’est-ce que tu cherches ? ») n’est pas une aide directe. Une indication sur la page, le bouton ou l’action à faire l’est. Calculer les résultats comme des nombres (« x sur n ») et préciser combien de personnes ont commencé chaque tâche.

### Efficience

- **Durée :** secondes mesurées entre le début de la consigne et la fin ou l’arrêt; noter les interruptions techniques séparément.
- **Clics/appuis :** reprendre le compteur, en précisant souris ou tactile. Ne pas assimiler ce nombre à toutes les actions; noter séparément le clavier.
- **Pages distinctes :** reprendre les noms de pages du CSV; noter manuellement les retours ou visites répétées si cela compte pour l’analyse.
- **Erreurs et détours :** noter les faits observés avant d’interpréter leur cause.
- Pour une synthèse, donner la médiane des durées des tâches réussies et le nombre de valeurs utilisées. Ne pas mélanger réussites, abandons et incidents techniques.

### Satisfaction — SEQ

Après chacune des trois tâches, demander : « Dans l’ensemble, cette tâche était… »

**1 Très difficile — 2 — 3 — 4 — 5 — 6 — 7 Très facile**

Consigner une note même après un échec, si la personne accepte de répondre.

### Satisfaction globale — SUS

À la fin, demander une réponse de 1 (pas du tout d’accord) à 5 (tout à fait d’accord) à chaque affirmation, dans cet ordre :

1. Je voudrais utiliser ce système fréquemment.
2. Ce système est inutilement complexe.
3. Ce système est facile à utiliser.
4. J’aurais besoin du soutien d’une personne technicienne pour être capable d’utiliser ce système.
5. Les différentes fonctionnalités de ce système sont bien intégrées.
6. Il y a trop d’incohérences dans ce système.
7. La plupart des gens apprendront à utiliser ce système très rapidement.
8. Ce système est très lourd à utiliser.
9. Je me suis senti·e très en confiance en utilisant ce système.
10. J’ai eu besoin d’apprendre beaucoup de choses avant de pouvoir utiliser ce système.

Pour calculer le SUS, soustraire 1 aux réponses impaires, soustraire les réponses paires de 5, additionner les dix contributions et multiplier par 2,5. Si une réponse manque, indiquer « incomplet » et ne pas calculer de score. Le SUS va de 0 à 100 et n’est pas un pourcentage. Il mesure une impression globale, pas la mémorisation à long terme.

### Fiche de résultats — une ligne par personne et par tâche

| Code | Appareil / saisie | Tâche | Résultat | Aide | Clics/appuis | Durée (s) | Pages distinctes | Erreurs / détours / faits observés | SEQ / 7 |
|---|---|---|---|---|---:|---:|---|---|---:|
| P1 | [à remplir] | T1 | [à remplir] | [aucune/neutre/directe] |  |  |  |  |  |
| P1 | [à remplir] | T2 | [à remplir] | [aucune/neutre/directe] |  |  |  |  |  |
| P1 | [à remplir] | T3 | [à remplir] | [aucune/neutre/directe] |  |  |  |  |  |

Copier les lignes pour chaque personne. Séparer les faits (« ouvre puis referme l’inventaire ») de l’interprétation (« ne comprend pas où équiper l’objet »). Anonymiser les citations et ne pas inclure de courriel, de nom ou de message privé.

### Feuille SUS

| Code | Q1 | Q2 | Q3 | Q4 | Q5 | Q6 | Q7 | Q8 | Q9 | Q10 | Score / 100 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| P1 |  |  |  |  |  |  |  |  |  |  |  |

## Déroulement et rapport

### Séance complète — environ 15 minutes

| Étape | Durée indicative |
|---|---:|
| Accueil, consentement et profil d’usage | 3 min |
| Tâches T1, T2 et T3, avec pensée à voix haute | 7 à 9 min |
| Trois notes SEQ | 1 min |
| SUS et questions de fin | 3 min |
| Remerciements | 1 min |

Questions de profil possibles : appareil le plus utilisé, expérience avec les jeux Web ou le pixel art, première visite de Fight & Draw. Questions finales : « Qu’est-ce qui t’a le plus surpris ? », « Qu’est-ce qui t’a paru le moins clair ? », « Que changerais-tu en premier ? »

### Démonstration du cours — 5 minutes maximum

Réserver environ 45 secondes à l’accueil et au consentement, 3 minutes aux trois tâches (environ 1 minute chacune), puis le temps restant au SEQ rapide, à une question de fin et aux remerciements. Si le temps manque, signaler que le SUS complet n’a pas été administré plutôt que de le présenter comme complété.

### Analyse et rapport final

Pour chaque tâche, rapporter le nombre de réussites sans aide, avec difficulté, avec aide, d’échecs, d’abandons et d’incidents techniques. Ajouter médiane et nombre de durées, clics/appuis observés, SEQ et SUS complets. Regrouper les problèmes par sévérité selon leur impact, leur fréquence et leur persistance. Chaque constat doit inclure une preuve, une conséquence et une correction vérifiable. Inclure aussi les éléments qui ont aidé les personnes.

Le rapport final doit préciser le nombre et le profil anonymisé des personnes, l’appareil, la version testée, les limites de l’échantillon, le fait que les comptes étaient déjà connectés et tout écart technique. Ne présenter aucune hypothèse de l’équipe comme un résultat observé.

| Tâche | Réussite sans aide | Avec difficulté | Avec aide | Échec / abandon | Médiane des temps réussis | SEQ médian / 7 |
|---|---:|---:|---:|---:|---:|---:|
| T1 — Pixel | [x/n] | [x/n] | [x/n] | [x/n] | [s, n= ] | [note, n= ] |
| T2 — Boutique | [x/n] | [x/n] | [x/n] | [x/n] | [s, n= ] | [note, n= ] |
| T3 — Clan | [x/n] | [x/n] | [x/n] | [x/n] | [s, n= ] | [note, n= ] |

## Vérification avant chaque séance

- [ ] Le serveur est en développement, l’URL commence par `localhost` et la base est réservée aux tests.
- [ ] Le panneau de séance crée un compte et ouvre le site connecté.
- [ ] La zone de pixel est restaurable, la boutique fonctionne et le clan de test est rejoignable.
- [ ] Le code participant est anonyme; aucune vraie adresse ou donnée personnelle n’est demandée.
- [ ] Les critères, les limites de temps et le script de consentement sont prêts.
- [ ] Le compteur démarre avant la lecture et s’arrête à la fin, à l’abandon ou à la limite.
- [ ] Les notes, le SEQ et le SUS sont prêts; aucun résultat n’est prérempli.
- [ ] Après la séance, le CSV est exporté et les données de test sont nettoyées selon le plan de l’équipe.
