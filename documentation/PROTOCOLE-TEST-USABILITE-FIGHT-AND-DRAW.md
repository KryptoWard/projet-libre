# Protocole d’essai d’utilisabilité — Fight & Draw

**Document équipe :** préparation, script de modération et consignes de saisie  
**Version :** 2, prévue pour les essais sur le VPS public  
**Participants :** 3 à 5 personnes, plus une démonstration avec le professeur

## En bref

- Faire les essais sur la version publique de Fight & Draw. Les comptes sont fictifs, mais la fresque et les salons utilisent la vraie base de données.
- Garder trois tâches : **T1 connexion + pixel**, **T2 achat + équipement d’un cosmétique**, **T3 clan + message + réclamation du trophée**.
- T4 n’est plus une tâche séparée : le trophée « Esprit de Clan » se réclame tout à la fin de T3.
- La séance est pilotée depuis `/usability-test.html`. Elle relève les clics/appuis, la durée et les pages distinctes. Les observations, le SEQ et le SUS sont consignés dans le formulaire.
- Il existe six comptes fixes : P1 à P5 et PROF. Les mots de passe sont montrés une seule fois lors de leur création. Ils ne doivent jamais être mis dans le formulaire ou le classeur.

## À savoir avant le jour J

### Ce que le test modifie sur le VPS

Les comptes sont créés dans la base réelle. Les pixels posés apparaissent sur le site public, les achats restent sur le profil de test, et les messages sont publiés dans le clan utilisé. Choisissez une zone blanche de la fresque et un message neutre, sans nom, courriel, mot de passe ni information personnelle. Ne supprimez pas de données de production après la séance sans accord de l’équipe responsable.

Les outils de création ne doivent être activés que pour la période des essais. Leur page doit être ouverte en HTTPS sur l’hôte autorisé. La clé organisateur reste dans l’équipe et dans la configuration privée du serveur; elle ne se met ni dans ce document partagé, ni dans le formulaire, ni dans le classeur.

### Participants et rôles

- Recruter 3 à 5 personnes qui ne font pas partie de l’équipe et connaissent peu Fight & Draw. Le professeur utilise le compte PROF pour une démonstration distincte.
- Attribuer un seul code par personne : P1, P2, P3, P4 ou P5; PROF pour le professeur. Ne pas inscrire de nom dans le formulaire.
- Une personne modère et lit les consignes; une autre observe et note les faits. Si vous êtes seuls, prenez les notes immédiatement après la séance.
- Noter appareil, navigateur et mode de saisie dans le formulaire. Séparer les résultats de la démonstration PROF de ceux des participants dans le rapport.

### Préparation du site

Avant de recevoir la première personne :

1. Le responsable VPS configure `ENABLE_USABILITY_TEST_TOOLS=true`, `USABILITY_TEST_ALLOWED_HOST` avec l’hôte HTTPS exact et une `USABILITY_TEST_ACCESS_KEY` aléatoire d’au moins 32 caractères. Il redémarre le service et vérifie que l’URL publique répond en HTTPS.
2. Ouvrir `https://fightanddraw.me/usability-test.html` (ou l’hôte exact configuré) dans un navigateur réservé à la séance. Autoriser les fenêtres contextuelles pour le site.
3. Saisir la clé organisateur et cliquer une seule fois sur **Générer les 6 identifiants**. Télécharger le CSV des identifiants, le garder hors du dossier de résultats et ne pas relancer la génération.
4. Préparer une zone blanche de la fresque principale, assez grande pour éviter de recouvrir une œuvre. Garder la même zone pour toutes les personnes et noter ses coordonnées dans les notes d’équipe.
5. Vérifier qu’un clan ouvert est disponible pour tous les comptes, sans demande d’invitation ni prérequis. Le trophée « Esprit de Clan » (`unique_join_clan`) doit devenir réclamable après l’adhésion.
6. Vérifier qu’un cosmétique de la boutique coûte au plus 1 000 pièces. Chaque compte reçoit 1 000 pièces et 50 pixels.
7. Si un compte interne distinct et non réservé aux six comptes est disponible, faire un pilote avant les séances. Sinon, vérifier seulement l’ouverture du panneau et du suivi sans consommer les comptes tests.

Les comptes sont créés sans boîte mail : leurs adresses utilisent le domaine réservé `.invalid`, sont déjà confirmées et ne reçoivent aucun courriel. Chaque compte ne peut être créé qu’une fois. Les mots de passe ne sont pas conservés par le site après leur affichage. En cas de perte du CSV, réactivez le mode organisateur avec la clé, saisissez à nouveau cette clé dans le champ prévu et choisissez **Renouveler les 6 mots de passe**. Cela conserve les comptes et leur progression, mais invalide les anciens mots de passe. Téléchargez immédiatement le nouveau CSV.

## Script à lire

### Accueil et consentement

Lire le texte à chaque personne avant d’ouvrir le compte :

> Merci de participer. Nous testons l’interface, pas toi. Il n’y a pas de bonne ou de mauvaise façon de faire et tu peux arrêter à tout moment. L’essai utilise un compte fictif sur la version publique : les pixels et messages de test seront visibles sur le site. N’utilise aucune information personnelle. Le suivi compte les clics ou appuis, la durée et les pages consultées; il ne récupère pas le texte saisi ni les frappes au clavier. Nous noterons tes réponses sous un code anonyme. L’enregistrement d’écran est facultatif et nécessite ton accord séparé. Est-ce clair et acceptes-tu de participer ?

Si la personne refuse, ne commencez pas. Demandez séparément l’accord d’enregistrement avant toute capture vidéo. Si elle accepte, saisir son code et ses réponses de profil dans le formulaire; ne pas filmer l’écran montrant les identifiants.

### Consigne de pensée à voix haute

> Pendant les tâches, dis à voix haute ce que tu cherches, ce que tu comprends et ce que tu t’attends à voir. Je ne vais pas te guider; si tu bloques, je pourrai seulement te demander : « Qu’est-ce que tu cherches maintenant ? »

Une relance neutre ne compte pas comme une aide directe. Ne pas nommer une page, un bouton ou une action.

## Tâches à faire

Pour chaque tâche, démarrer le compteur dans la page organisateur **juste avant** de lire le texte. Arrêter à la fin, à l’abandon ou après trois minutes. Demander ensuite la note SEQ avant de passer à la suite.

### T1 — Se connecter et poser un pixel

**Préparation :** remettre à la personne la ligne d’identifiants qui correspond à son code; ne pas saisir le mot de passe à sa place. La fenêtre participante s’ouvre sur la page de connexion.  
**À lire :**

> Connecte-toi à Fight & Draw avec les identifiants que je t’ai remis, puis contribue à la fresque principale en posant un pixel bleu dans la zone indiquée. Dis-moi quand tu penses avoir terminé.

**Réussite :** connexion réussie et pixel bleu posé dans la zone prévue.  
**Observer :** compréhension de l’adresse fictive et du mot de passe, erreurs de connexion, découverte de la fresque, choix de la couleur et de la case, confirmation et retours.  
**Limite :** 3 minutes.

### T2 — Acheter et équiper un cosmétique

**À lire :**

> Tu veux personnaliser ton profil. Choisis un élément de personnalisation qui te plaît, achète-le et équipe-le. Dis-moi quand tu penses avoir terminé.

**Réussite :** un cosmétique admissible est acheté puis apparaît comme équipé sur le site ou dans l’inventaire.  
**Observer :** découverte de la boutique, compréhension du prix et du solde, différence entre acheter et équiper, confirmations et retours en arrière.  
**Limite :** 3 minutes.

### T3 — Rejoindre un clan, écrire et réclamer le trophée

**À lire :**

> Tu veux rejoindre une communauté. Rejoins un clan disponible, envoie un court message neutre dans sa messagerie, puis récupère la récompense du trophée qui devient accessible après ton adhésion. Dis-moi quand tu penses avoir terminé.

**Réussite :** adhésion au clan préparé, envoi d’un message neutre, puis réclamation du trophée « Esprit de Clan ». Le trophée est l’étape finale de T3; il n’y a pas de T4 séparée.  
**Observer :** découverte de la liste des clans, compréhension de l’adhésion, accès à la messagerie, confirmation d’envoi, découverte du trophée et compréhension de l’action de réclamation.  
**Limite :** 3 minutes. Si le trophée ne se débloque pas après l’adhésion, noter l’incident et ne pas expliquer où le chercher.

## Piloter le compteur

1. Sur `/usability-test.html`, choisir le code de la personne et cliquer **Ouvrir l’écran de connexion**. La personne saisit elle-même les identifiants. La connexion est bien mesurée dans T1.
2. Quand le statut indique que la fenêtre participante est prête, démarrer T1 avant de lire son scénario.
3. Après chaque tâche, arrêter le compteur, noter le résultat, l’aide donnée, les erreurs et les détours; demander la note SEQ.
4. Pour T2 et T3, lancer la tâche correspondante depuis la fenêtre organisateur. T3 comprend le trophée à la fin.
5. Après la dernière tâche, exporter `essais-utilisabilite.csv`. Le fichier ne contient que le code, la tâche, les clics/appuis, la durée et les pages distinctes.

Le compteur ne compte pas les saisies au clavier, le défilement ni les erreurs. Il mesure les clics/appuis réellement faits dans la fenêtre participante et les pages distinctes consultées pendant la tâche. Le CSV est gardé localement dans le navigateur jusqu’à son export ou son effacement. Effacer ce CSV ne supprime aucun pixel, achat, compte ou message de la base réelle.

## Formulaire et classeur

### Formulaire

Avant les séances, garder le consentement, l’accord d’enregistrement facultatif, le code, l’appareil, le navigateur et les questions d’expérience. Mettre à jour les questions ainsi :

- T1 : connexion et pose d’un pixel; SEQ et commentaire facultatif.
- T2 : achat et équipement d’un cosmétique; SEQ et commentaire facultatif.
- T3 : adhésion à un clan, message et réclamation du trophée; SEQ et commentaire facultatif.
- Supprimer la section T4, sa note SEQ et son commentaire. Garder les 10 questions SUS et les questions ouvertes.

Ne pas demander d’adresse e-mail. L’identifiant est P1 à P5 ou PROF. Le formulaire ne doit jamais contenir un mot de passe.

### Classeur de résultats

- L’onglet **Réponses au formulaire 1** est alimenté par Google Forms; ne supprimez pas les lignes existantes.
- **Calcul SUS & Synthèse** calcule les trois SEQ, le SUS et le nombre de réponses à partir des codes réellement reçus. L’objectif est de 3 à 5 participants plus une réponse PROF.
- Dans **Suivi des essais**, coller les lignes de données du CSV du site (sans son en-tête) en A2:E. Compléter ensuite résultat observé, aide, faits observés et SEQ dans F:I.
- Ne collez jamais `identifiants-comptes-tests.csv` dans le classeur ou le formulaire. Gardez-le séparément et supprimez-en la copie de travail après la séance selon la décision de l’équipe.

### SEQ — après chaque tâche

Lire exactement :

> Dans l’ensemble, cette tâche était…

Faire choisir une note de 1 à 7 : **1 Très difficile — 2 — 3 — 4 — 5 — 6 — 7 Très facile**. Noter même après une tâche échouée, si la personne accepte de répondre.

### SUS — à la fin

Demander une réponse de 1 (pas du tout d’accord) à 5 (tout à fait d’accord) pour chaque affirmation, dans cet ordre :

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

Le classeur calcule le SUS sur 100 : pour chaque réponse impaire, soustraire 1; pour chaque réponse paire, calculer 5 moins la réponse; additionner les 10 résultats puis multiplier par 2,5. Une réponse manquante rend le score incomplet. Le SUS n’est pas un pourcentage.

### Questions de fin

Lire ces questions sans suggérer de réponse :

- Qu’est-ce qui t’a le plus dérouté ou posé problème ?
- Qu’est-ce qui t’a le plus plu sur Fight & Draw ?
- Si tu pouvais améliorer une seule chose en priorité, que changerais-tu ?

## Noter et analyser

Pour chaque tâche, classer le résultat dans une seule catégorie : réussite sans aide; réussite avec difficulté; réussite après aide directe; échec; abandon; incident technique. Une relance neutre n’est pas une aide directe. Si un problème technique empêche la tâche, le rapporter séparément de l’utilisabilité.

Noter des faits concrets avant les interprétations : « ouvre puis ferme l’inventaire » plutôt que « ne comprend pas l’inventaire ». Rapporter les résultats en nombres bruts (« 3 personnes sur 5 »), avec l’effectif réellement observé. Présenter la démonstration PROF à part. Pour les durées, donner la médiane des réussites et le nombre de valeurs incluses; ne pas mélanger réussites, échecs, abandons et incidents.

Un constat final doit comprendre une preuve observée, sa conséquence pour la personne et une amélioration vérifiable. Signaler les limites du petit échantillon et ne pas généraliser à toutes les personnes utilisatrices.

## Déroulement indicatif

| Étape | Durée |
|---|---:|
| Accueil, consentement et profil | 3 min |
| T1, T2 et T3 avec pensée à voix haute | 7 à 9 min |
| Trois notes SEQ | 1 min |
| SUS et questions de fin | 3 min |
| Remerciements | 1 min |

Pour une démonstration de 5 minutes avec le professeur, réduire les tâches à environ une minute chacune. Ne pas présenter un SUS comme complet si les dix réponses n’ont pas été recueillies.

## Vérification juste avant la séance

- [ ] L’URL est publique, en HTTPS et correspond à l’hôte autorisé.
- [ ] Le mode organisateur s’ouvre avec la clé; les six comptes ont été générés une seule fois.
- [ ] La copie des identifiants est conservée séparément et correspond au code choisi.
- [ ] La fresque possède une zone blanche prévue; le clan de test est ouvert.
- [ ] Le formulaire ne contient plus de tâche T4 distincte et ne demande aucun e-mail.
- [ ] Le participant a été informé que ses actions auront lieu sur le site public.
- [ ] Le compteur commence avant la consigne et s’arrête à la fin de chaque tâche.
- [ ] Le CSV des clics, le formulaire et les notes restent associés uniquement par code anonyme.
