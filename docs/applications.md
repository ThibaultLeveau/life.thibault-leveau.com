# Vos applications LifeOS

Après connexion, l’**Accueil** est un Dashboard : vos applications activées défilent sur une seule ligne et une carte permet de commencer une conversation avec [Life AI](assistant.md). La **Bibliothèque** gère les activations. Les boutons du carrousel, le glissement tactile et les touches fléchées/Début/Fin permettent de parcourir les cartes.

Le menu du Dashboard donne accès à toutes vos applications activées, sur ordinateur comme sur mobile. Le menu Life AI reste consacré aux conversations, à la mémoire et à ses réglages.

## Ouvrir une application rapidement

**Life AI apparaît en premier** dans le catalogue et, lorsqu’elle est activée, dans les raccourcis et le menu du Dashboard. Touchez une tuile pour ouvrir l’application ; la rangée compacte conserve le glissement tactile et les touches fléchées/Début/Fin.

**Toutes les applications** ouvre un sélecteur avec les noms complets et les descriptions de vos applications activées. Sur ordinateur, **Ctrl+K / ⌘K** l’ouvre aussi depuis l’accueil, hors champ de saisie et hors dialogue. Sur mobile, la liste s’adapte à une colonne et reste défilante, même avec beaucoup d’applications.

Saisissez quelques lettres du nom, de la description ou de l’identifiant (par exemple `tasks`) : la recherche ignore la casse, les accents et les espaces superflus. Tous les mots saisis doivent correspondre. **Entrée** après une recherche ouvre le premier résultat ; **↓ / ↑** parcourt les résultats, **Tab** suit les liens, **Échap** ferme le sélecteur et rend le focus. **Effacer la recherche** retrouve toutes les applications. Sans résultat, essayez un autre terme ou ouvrez la bibliothèque pour activer une application.

La recherche reste en mémoire pendant l’ouverture du sélecteur ; elle n’est ni enregistrée sur le compte, ni envoyée au serveur, ni placée dans l’URL. Les applications désactivées sont exclues et une actualisation du catalogue met aussi les résultats à jour. Quitter le Dashboard reste protégé si vous avez commencé un message.

![Sélecteur : recherche et noms complets des applications activées.](assets/screenshots/fr/general-app-picker.png){ loading=lazy }

![Sélecteur sur mobile à 320 px.](assets/screenshots/fr/general-app-picker-mobile.png){ loading=lazy }

## Le store LifeOS

La bibliothèque devient **LifeOS Store**. Chaque application possède une icône et une couleur distinctes, reprises dans le Dashboard, la navigation et les réglages. La recherche porte sur le nom et la description, sans distinction de casse ou d’accents. Les filtres **Toutes**, **Activées** et **À découvrir** permettent de choisir ; effacer la recherche ou **Voir toutes les applications** réinitialise la vue.

**Habitudes** (anciennement Suivi) s’appelle **Habit Tracker** en anglais. **Cuisine** (anciennement Recettes & Liste de courses / Cook & Shop) s’appelle **Cooking Planner** en anglais. Cuisine réunit recettes et listes de courses ; elle ne propose pas de calendrier de menus. Les noms changent, les identifiants `tracking` et `recipes`, les URL, les données et les activations restent identiques.

Les boutons **Activer** et **Désactiver** sont des interrupteurs accessibles au clavier ; **Ouvrir** apparaît après activation confirmée. Un changement depuis une vue filtrée rend le focus au filtre actif si la carte disparaît. Recherche et filtre restent temporaires, sans réglage à enregistrer.

![LifeOS Store à 320 px en thème sombre.](assets/screenshots/fr/general-store-mobile.png){ loading=lazy }

## Se connecter

1. Ouvrez LifeOS et saisissez l’identifiant et le mot de passe fournis par votre administrateur. Il n’existe pas d’inscription publique.
2. Choisissez la langue du formulaire si nécessaire, puis **Se connecter**. Votre langue de compte s’applique après connexion.
3. En cas d’oubli, demandez à votre administrateur de réinitialiser le mot de passe ; cela déconnecte les sessions existantes.
4. Utilisez **Se déconnecter** dans le footer quand vous quittez un appareil partagé. Une session expirée demande de se reconnecter.

![Formulaire de connexion LifeOS en français.](assets/screenshots/fr/general-login.png){ loading=lazy }

## Choisir ses applications

1. Ouvrir **Bibliothèque** dans la navigation de l’accueil.
2. Utiliser l’interrupteur **Activer / Désactiver** sur la carte d’une application.
3. Ouvrir l’application ou revenir à l’accueil : les liens et outils disponibles reflètent le choix enregistré.

Le réglage appartient à votre compte et persiste après rechargement, déconnexion et sur vos autres appareils. La bibliothèque affiche l’état enregistré et signale les erreurs ; une erreur réseau ne présente pas un changement comme réussi. Les interrupteurs fonctionnent aussi au clavier (Tab puis Espace).

Une désactivation ne supprime **aucune donnée** : espaces, tâches, archives, échéances, récurrences, préférences et historique restent conservés. L’application disparaît de l’accueil et son accès est bloqué. Un lien direct comme `/tasks?space=…` propose d’ouvrir la bibliothèque. Réactivez l’application pour retrouver vos données. Désactiver n’archive pas les tâches et ne change pas leurs dates.

Si toutes les applications sont désactivées, le Dashboard affiche un lien vers la bibliothèque ; la carte Life AI invite à l’activer. Connexion, thème et réglages fournisseur communs restent accessibles. Un onglet actualise le catalogue au retour au premier plan ; une requête refusée après désactivation retire aussi les données privées de l’écran. Il n’y a pas de synchronisation instantanée entre appareils.

![Bibliothèque : activer une application avant de l’ouvrir.](assets/screenshots/fr/general-library.png){ loading=lazy }

*Bibliothèque : activer une application avant de l’ouvrir.*

## Applications disponibles

**Tâches** est la première application livrée : [espaces, agenda, listes, kanban et récurrences](taches.md). Elle est activée par défaut, y compris pour les comptes et données existants.

**Sport** est disponible, désactivée par défaut : [exercices, programmes, entraînements, mensurations et statistiques](sport.md).

Les tâches ménagères et les plantes sont des pistes futures. Ils ne sont pas encore disponibles ni activables. Une nouvelle application apparaîtra dans la bibliothèque lors de sa livraison et sera désactivée par défaut.

## Connexion et apparence

L’accueil, la bibliothèque et les applications partagent la même connexion et le thème clair/sombre/système. Le menu du compte permet de changer l’apparence ou de se déconnecter. Une session expirée ramène au formulaire de connexion et retire les données privées de l’écran. Les pages HTML ne contiennent aucune donnée personnelle ; elles sont chargées par l’API après connexion.

Le catalogue et l’activation sont aussi accessibles par l’[API versionnée](api.md#bibliotheque-et-activation), indépendamment de l’interface.

![Dashboard : applications sur une ligne et démarrage d’une conversation.](assets/screenshots/fr/general-home.png){ loading=lazy }

*Dashboard : applications sur une ligne et démarrage d’une conversation.*

## Français ou anglais

Le menu du compte propose **Langue / Language**, disponible aussi dans la navigation mobile. Le choix est enregistré pour tout LifeOS, indépendamment du thème, et conservé après reconnexion. Les textes personnels restent intacts. Les comptes existants commencent en français ; avant connexion, le navigateur choisit la langue du formulaire. Voir [les règles détaillées](internationalisation.md) et le [guide anglais](en/applications.md).

## Navigation commune

Tâches, Sport, Habitudes, Objectifs OKR et Recettes partagent la même barre supérieure et la même barre latérale. Le fil d’Ariane indique l’application et la vue courante. Sur mobile, **Ouvrir la navigation** affiche les mêmes liens et le même footer ; **Échap** ou **Fermer la navigation** referme le menu.

Le footer propose, dans l’ordre, la **Bibliothèque des applications**, la **Documentation** propre à l’application et à la langue courante, le thème **clair / sombre / système**, la **Langue**, puis l’utilisateur et **Se déconnecter**. Thème et langue sont conservés sur le compte par l’API. Les archives et réglages métier restent dans la navigation de chaque application.

![Navigation mobile : bibliothèque, documentation et préférences du compte.](assets/screenshots/fr/general-navigation-mobile.png){ loading=lazy }

*Navigation mobile : bibliothèque, documentation et préférences du compte.*

<a id="suivi-disponible"></a>

## Habitudes disponible

**Habitudes** est désactivée par défaut. Activez-la pour configurer vos habitudes et objectifs, relier les données Tâches/Sport, remplir les périodes en cours et consulter calendrier, statistiques et réussites. [Guid’Habitudes](tracking.md). Désactiver une source empêche ses nouvelles lectures dans les intégrations ; les instantanés déjà enregistrés dans Habitudes sont conservés.

## Objectifs OKR disponible

**Objectifs OKR** est désactivée par défaut. Activez-la pour définir vos horizons personnels/professionnels, préciser les résultats clés, avancer dans le kanban trimestriel et revoir les réalisations passées. Les plans trimestriels tiennent dans un mois. La source de métriques et les 60 quêtes sont découvertes automatiquement par Habitudes lorsque l’application est activée. [Guide OKR](okr.md).

## Recettes et courses disponible

**Cuisine** est désactivée par défaut. Activez-la pour conserver vos recettes, adapter les portions, choisir parmi 301 ingrédients bilingues ou vos ingrédients personnels, préparer des listes qui cumulent les quantités et réutiliser vos modèles ou anciennes listes. Le mode magasin, les quatre métriques Habitudes et 60 quêtes sont inclus. [Guide](recipes.md).

## Utiliser la documentation et le clavier

Le lien **Documentation** d’une application ouvre uniquement son guide dans la langue du compte. **Toutes les documentations** permet de changer de guide ; **English / Français** ouvre la même page traduite sans modifier votre compte. La recherche reste limitée au guide et à sa langue.

Utilisez Tab/Maj+Tab pour parcourir les commandes, Entrée ou Espace pour les activer, et Échap pour fermer les menus et dialogues. Sur mobile, ouvrez la navigation pour retrouver tous les liens. Les modifications non enregistrées demandent confirmation avant une sortie concernée. Consultez le [guide de progression](progression.md) pour les niveaux, quêtes, jours d’utilisation et vacances.

Les préférences sont réunies dans les [réglages généraux](settings.md). Le lien Réglages de l’application ouvre sa section ; fuseau de progression et vacances se trouvent dans Général, jours d’utilisation dans chaque application.

## Démarrer avec Life AI

Life AI est disponible sur `/ai`, désactivée par défaut pour les nouveaux comptes. La migration conserve son accès pour les comptes déjà présents. Activez-la dans la bibliothèque. Sur le Dashboard, saisissez un message puis **Discuter** ou Entrée (Maj+Entrée ajoute une ligne). Life AI reçoit le brouillon et l’envoie une fois au fournisseur configuré. Sans configuration, il reste modifiable dans le chat. Les idées proposées remplissent seulement le champ. Retour/rechargement ne renvoient pas le message ; un brouillon reste uniquement en mémoire pendant la visite. Désactiver Life AI conserve conversations, mémoire, sources et réglages.

## Patrimoine

Activez [Patrimoine](wealth.md) pour déclarer comptes et dettes, saisir leurs montants en un relevé et suivre leur évolution. Les types sont personnalisables ; les dettes mensualisées disposent d’un échéancier prérempli corrigeable. Désactiver conserve tout l’historique.


## Notes

Activez **Notes** pour retrouver l’éditeur et les pages sur `/notes`. L’application est désactivée par défaut ; la désactivation conserve toutes les pages, images et versions. [Guide Notes](notes.md).

## Agenda

Dixième application, **Agenda** est désactivée par défaut. Elle réserve des rendez-vous et blocs de travail, répétés ou ponctuels, avec des tâches existantes assignées à une seule occurrence. Son activation reste indépendante de Tâches ; désactiver l’une ou l’autre conserve les données. [Guide](agenda.md).
