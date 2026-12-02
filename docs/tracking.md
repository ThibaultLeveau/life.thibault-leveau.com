<a id="suivi-habitudes-et-objectifs"></a>

# Habitudes : votre rythme au quotidien

[English guide](en/tracking.md)

Activez **Habitudes** dans la bibliothèque, puis ouvrez `/tracking`. L’application partage la navigation, le compte, la langue et le thème de Sport. Elle est désactivée par défaut ; la désactiver conserve toutes vos données.

## Une interface à votre rythme

L’identité améthyste et le logo Habitudes reprennent ceux de l’accueil et du Store LifeOS. La navigation commune reste identique aux autres applications. Sur **Aujourd’hui**, les cartes regroupent nom, période, score et action ; l’anneau résume les suivis quotidiens terminés. Sur mobile, le bouton **+** ouvre « Créer un suivi » et les cartes compactes laissent plusieurs habitudes visibles. Les thèmes clair, sombre et système restent disponibles.

![Aujourd’hui sur mobile : plusieurs habitudes et leurs actions visibles.](assets/screenshots/fr/tracking-today-mobile.png){ loading=lazy width="390" }

## Composer votre suivi

Dans **Mes suivis → Créer un suivi**, choisissez un nom, un premier jour et une fréquence : quotidien, hebdomadaire (lundi–dimanche), mensuel ou annuel. Le fuseau IANA, par exemple `Europe/Paris`, définit vos journées, même pendant un changement d’heure. Les réglages de l’application définissent le fuseau du tableau de bord et le défaut des nouveaux suivis.

Ajoutez jusqu’à 30 données :

| Type | Exemple | Saisie |
| --- | --- | --- |
| Nombre | Eau bue, pages lues | Valeur décimale et unité libre |
| Oui / Non | Sortir marcher | Deux commandes tactiles ; Non est une réponse |
| Durée | Lecture, sommeil | Heures et minutes ; conservation en minutes |
| Échelle | Énergie de 0 à 10 | Boutons si l’intervalle comporte au plus 11 entiers |
| Choix | Humeur | De 2 à 20 choix personnels |
| Note | Ce que je retiens | Texte, jusqu’à 4 000 caractères |

Une donnée peut être facultative. Pour les suivis quotidiens, cochez ses jours : par exemple une marche le lundi et le mardi, et l’eau chaque jour. Les autres fréquences demandent une saisie par période, sans répétition quotidienne des champs. Un jour sans donnée prévue est un jour de repos.

Vous pouvez fixer un objectif : au moins, au plus, entre deux bornes ou exactement. L’écart qui donne 0/10 contrôle la progression du score ; l’importance permet de pondérer chaque objectif. Exemple : au moins 2 litres, écart 2 litres → 0 litre = 0/10, 1 litre = 5/10, 2 litres ou plus = 10/10. Pour Oui/Non et Choix, réussir vaut 10, l’autre réponse vaut 0. Les notes n’ont pas de score.

![Éditeur de suivi : choisir les données et les objectifs à mesurer.](assets/screenshots/fr/tracking-editor.png){ loading=lazy }

*Éditeur de suivi : choisir les données et les objectifs à mesurer.*

## Relier Tâches ou Sport

Choisissez **Depuis une application**, puis l’application et une mesure. La recherche porte sur les noms et descriptions. Choisissez la période du suivi ou une journée, semaine, mois ou année autour du jour de saisie. Ajoutez les filtres proposés, cherchez leurs valeurs et calculez un aperçu avant de sélectionner la mesure.

Exemples :

- Tâches terminées cette semaine, dans un espace donné, avec une échéance dépassée lors de la résolution.
- Nombre de changements manuels d’échéance aujourd’hui, pour les tâches reportées plus de trois fois **dans cette période et ces filtres**.
- Entraînements terminés ce mois-ci pour un programme, ou séries d’un exercice particulier.
- Volume soulevé, durée enregistrée, distance, dernière mensuration ou variation entre deux mesures.

Les applications sources doivent être activées. Les filtres restent limités à vos propres espaces, programmes et exercices. Une valeur absente ou une source indisponible n’est pas zéro. Les métriques d’état actuel, comme les tâches actuellement ouvertes, ne reconstituent pas le passé ; elles sont signalées dans le sélecteur.

L’activité mesurée correspond aux actions et résultats enregistrés dans les applications. Le temps d’écran, le nombre de visites et la durée passée dans les pages ne sont pas collectés. Consultez le [catalogue détaillé des intégrations](integrations.md) pour les calculs et limites de chaque mesure.

## Votre moment de suivi

**Aujourd’hui** regroupe les périodes en cours des quatre fréquences. **Commencer** ouvre une saisie guidée, une donnée à la fois. **Enregistrer et continuer** conserve un brouillon ; **Enregistrer et fermer** permet de reprendre plus tard. **Terminer le suivi** exige les réponses obligatoires et au moins une valeur. Zéro et Non sont valides.

Les mesures automatiques sont calculées par le serveur lors de l’enregistrement initial. Une saisie enregistrée garde ses valeurs et sa provenance : une tâche résolue plus tard ne modifie pas silencieusement le résultat. **Actualiser les données automatiques** recalcule les sources à la prochaine sauvegarde. Cette correction apparaît dans l’historique, comme les modifications manuelles. Si la source est indisponible, une donnée obligatoire empêche de terminer ; les anciennes valeurs restent consultables sans actualisation.

Une erreur de sauvegarde conserve le formulaire et affiche le problème. Une modification concurrente provoque un conflit : rechargez la saisie et reportez votre correction. L’interface prévient avant de quitter une saisie modifiée. Aucun brouillon métier n’est stocké dans le navigateur ; déconnexion ou expiration retirent les données privées.

![Aujourd’hui : commencer ou reprendre la saisie des périodes prévues.](assets/screenshots/fr/tracking-today.png){ loading=lazy }

*Aujourd’hui : commencer ou reprendre la saisie des périodes prévues.*

![Saisie guidée mobile : une donnée à la fois, avec sauvegarde explicite.](assets/screenshots/fr/tracking-entry-mobile.png){ loading=lazy width="390" }

## Lire le calendrier

La vue **Mois** montre :

- Le résultat sur 10, du rouge au vert en passant par l’ambre.
- La coche et le nombre de suivis terminés : une saisie complète peut avoir **0/10**.
- Les jours sans saisie en pointillés, les saisies partielles et les jours sans suivi prévu.

Choisissez un jour pour voir les réponses et reprendre une saisie passée. Les flèches du clavier naviguent entre les jours ; Début/Fin naviguent dans la semaine. Le focus est conservé sur le jour choisi lors du passage à un autre mois. La vue **Année** affiche douze mini-calendriers ; choisir un mois revient à son détail. Le filtre permet de retrouver aussi les suivis archivés. Sur mobile, les cases compactes affichent le jour, le score sur 10 et l’état de saisie. Le dénominateur « /10 » et le nombre de suivis terminés ne sont pas répétés dans chaque case ; la légende indique l’échelle et le panneau du jour présente les données renseignées, le pourcentage et chaque suivi. Le détail vient sous la grille. Les cibles des jours mesurent au moins 44 px, y compris à 320 px de largeur, sans défilement horizontal de la page.

Les vues **Mois** et **Année** affichent désormais **toutes les fréquences** dans leurs cases. Une date réunit les suivis quotidiens prévus ce jour-là et les suivis hebdomadaires, mensuels et annuels dont la période couvre cette date, à partir du premier jour du suivi. Le filtre s’applique à toutes les fréquences, y compris les archives.

Par exemple, une saisie hebdomadaire du **16 au 22 novembre** apparaît sur ces sept dates ; celle du **30 novembre au 6 décembre** apparaît dans les deux mois. Le panneau du jour donne le nom, la fréquence, les bornes complètes, le score et l’action de chaque suivi. Tous les jours d’une même période ouvrent **la même saisie** : une correction actualise donc toute la période. Le score affiché est celui de la période enregistrée, pas la preuve d’une activité distincte chaque jour.

Les périodes futures restent visibles mais leur saisie est désactivée tant qu’elles n’ont pas commencé dans le fuseau du suivi. Une date future dans une période déjà commencée permet d’ouvrir cette période à la date locale d’aujourd’hui. Les dates antérieures au premier jour du suivi restent vides. Les statistiques comptent chaque période une seule fois ; cet affichage ne multiplie ni les saisies, ni les points, ni les séries.

Le score d’une case est la moyenne pondérée des objectifs de tous les suivis couvrant cette date. Sans aucune réponse évaluée, il reste inconnu (`—`). Une réponse obligatoire manquante contribue provisoirement pour zéro ; les objectifs facultatifs sans réponse sont exclus. Un score 10 est réservé aux objectifs effectivement atteints. Le score moyen des statistiques est la moyenne des saisies ayant un score, toutes fréquences confondues ; la régularité rapporte les périodes terminées aux périodes attendues, même encore en cours.

![Calendrier : les couleurs et scores distinguent les périodes renseignées.](assets/screenshots/fr/tracking-calendar.png){ loading=lazy }

*Calendrier : les couleurs et scores distinguent les périodes renseignées.*

![Année : les douze mois incluent les suivis de toutes les fréquences.](assets/screenshots/fr/tracking-calendar-year.png){ loading=lazy }

## Progresser et conserver l’historique

Sur mobile, Réussites conserve un sélecteur d’applications défilant horizontalement, une carte de niveau compacte et les compteurs de série côte à côte ; le mur des quêtes reste accessible plus rapidement.

Les statistiques montrent vos mesures dans le temps et une table des valeurs. Vous pouvez explorer une mesure de Tâches ou Sport sur la période choisie.

**Réussites** devient un espace de progression par application : **60 quêtes chacune**, points d’expérience, niveaux de plus en plus exigeants jusqu’à 100, dix titres et journal des gains. Le badge commun en haut à droite affiche niveau, titre et série, avec les quêtes proches. Les réglages proposent les jours d’utilisation par application et des vacances globales. Consultez le [guide des réussites](progression.md) pour les barèmes, les conditions de séries, les corrections et l’historique repris.

Les saisies existantes gardent leur définition et leurs objectifs. Les changements s’appliquent aux nouvelles périodes : au plus tôt le jour local de modification, ou à la prochaine période pour un suivi déjà commencé. Pour éviter de mélanger des historiques différents, fréquence, premier jour et fuseau ne se modifient pas ; créez un autre suivi pour les changer. Changer le type ou l’unité d’une donnée crée une nouvelle série de mesures.

**Archiver** retire un suivi des périodes à remplir, sans supprimer ses saisies. **Archives → Restaurer** le réactive. Le calendrier conserve les périodes passées et les périodes longues déjà commencées ; les nouvelles périodes respectent les dates d’archive/restauration. Les suivis actifs se réordonnent avec Monter/Descendre. Jusqu’à 50 suivis peuvent être actifs. Il n’y a pas de suppression définitive dans l’interface ou l’API.

Toutes ces opérations sont accessibles par l’[API versionnée](tracking-api.md). Le calendrier et les tendances acceptent au plus 367 jours par requête ; les séries/entrées lues et les évaluations de métriques sont bornées à 20 000 éléments. Les données et leurs historiques sont inclus dans les [sauvegardes PostgreSQL](sauvegardes.md#migration-0009-suivi).

![Statistiques : choisir un suivi pour lire ses tendances.](assets/screenshots/fr/tracking-statistics.png){ loading=lazy }

*Statistiques : choisir un suivi pour lire ses tendances.*

![Sur mobile, sélectionner un jour puis lire son détail sous le calendrier.](assets/screenshots/fr/tracking-calendar-mobile.png){ loading=lazy width="390" }

*Sur mobile, sélectionner un jour puis lire son détail sous le calendrier.*

Les préférences sont réunies dans les [réglages généraux](settings.md). Le lien Réglages de l’application ouvre sa section ; fuseau de progression et vacances se trouvent dans Général, jours d’utilisation dans chaque application.

![Ouvrir Réglages pour adapter les préférences et les jours d’utilisation de cette application.](assets/screenshots/fr/tracking-settings.png){ loading=lazy }

*Ouvrir Réglages pour adapter les préférences et les jours d’utilisation de cette application.*
