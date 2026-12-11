# Utiliser les tâches

La navigation partage son design avec Sport. Le footer propose bibliothèque, documentation Tâches, thème, langue et utilisateur/déconnexion. **Archives des espaces** reste disponible parmi les liens métier. Voir la [navigation commune](applications.md#navigation-commune).

Tâches est une application de LifeOS, activée par défaut. Retrouvez-la sur l’accueil ou réactivez-la dans la [bibliothèque](applications.md). Une désactivation bloque son accès sans changer les données ni l’historique.


## Une interface compacte sur ordinateur et mobile

Tâches reprend son logo vert de l’accueil et de la bibliothèque, avec une signature compacte, des titres lisibles et des commandes regroupées. Le cadre de navigation et le footer restent communs à LifeOS.

- **Nouvelle tâche** est dans l’en-tête ; sur mobile, son bouton **+** conserve un nom accessible.
- Dans un espace, **Liste / Tableau**, recherche, filtres et **Afficher** partagent une barre compacte. **Importer des tâches** se trouve dans **Afficher**, avec tri, densité et configuration des sections.
- Dans **À venir**, les quatre périodes restent sur une ligne. **Autre** ouvre la période personnalisée ; **Rechercher et filtrer** contient aussi **Inclure les retards** et **Afficher les tâches terminées**. Ces préférences restent enregistrées par l’API.
- Le compteur et la sélection partagent une ligne. Les métadonnées disposent de la largeur de la tâche ; les chemins d’espace longs sont abrégés visuellement et restent accessibles. Le kanban défile dans sa propre zone, sans élargir la page.

Les messages de confirmation apparaissent en bas de l’écran pour laisser les actions de l’en-tête accessibles. Les actions, filtres, archives, déplacements et données conservent leurs [API existantes](api.md). Aucun nouveau réglage persistant, stockage ou migration. Les cibles tactiles de 44 px, le clavier et les protections de brouillon sont conservés.

![Agenda compact à 320 px.](assets/screenshots/fr/tasks-agenda-mobile.png){ loading=lazy }

![Liste sur mobile.](assets/screenshots/fr/tasks-list-mobile.png){ loading=lazy }

![Kanban mobile en thème sombre.](assets/screenshots/fr/tasks-board-mobile.png){ loading=lazy }

## Interactions immédiates

Cocher une tâche affiche aussitôt sa validation avec une courte animation. Vous pouvez cocher une autre tâche immédiatement. Création, édition, déplacement, duplication, archivage/restauration, actions groupées et réglages s’affichent également sans attendre leur enregistrement. Les listes, le tableau et **À venir** restent utilisables ; le statut en haut de la page indique les actions en cours d’enregistrement.

La prochaine échéance d’une tâche récurrente apparaît à réception du calcul serveur. Les dates saisies en langage naturel restent validées avant l’envoi. Les confirmations d’archivage et validations de formulaire restent présentes.

Si l’enregistrement échoue, un message précise le problème et l’affichage est rapproché des données enregistrées. Les autres actions indépendantes continuent. **Reprendre la saisie** permet de récupérer un brouillon de tâche, y compris après navigation entre les vues. Après un conflit, vérifiez les valeurs enregistrées avant de soumettre à nouveau. Après une interruption réseau, rechargez pour vérifier si l’action a été enregistrée avant de la renouveler.

Attendez la fin du statut d’enregistrement avant de fermer ou recharger la page : les actions en attente ne sont pas conservées hors connexion. Le navigateur avertit si vous tentez de quitter pendant l’enregistrement. L’animation respecte le réglage système de réduction des mouvements.

## Recherche globale et navigation

**Rechercher** dans la barre latérale, ou Ctrl/⌘ K hors dialogue, ouvre une recherche dans les titres et descriptions de tous les espaces. Les filtres choisissent espace, priorité, étiquette et état : ouvertes, terminées, ouvertes et terminées, ou archives. L’état initial de la recherche inclut les tâches terminées. La recherche dans la barre d’un espace reste limitée à cet espace.

La recherche ignore la casse et les accents, dans toutes les vues et par API : « Preparer » retrouve « Préparer ». Les titres et descriptions restent affichés tels qu’ils ont été enregistrés. `%` et `_` sont des caractères littéraux. Il s’agit d’une recherche de sous-chaîne, sans correction orthographique ni translittération (par exemple `œ` et `oe` restent distincts).

![Recherche sans accents, avec le titre original conservé.](assets/screenshots/fr/tasks-search.png)

**Toutes les tâches**, **Sans échéance** et **Archives des tâches** donnent des accès directs. Les filtres globaux sont dans l’URL, sans stockage métier dans le navigateur. Les boutons précédent/suivant du navigateur retrouvent ces vues et leurs critères. Les liens d’espace sur les résultats et les liens parents dans un espace rendent la hiérarchie navigable.

Dans **À venir**, la recherche, l’espace, la priorité et l’étiquette sont enregistrés avec les préférences d’agenda via l’API. **Nouvelle tâche** demande l’espace de destination. Les réglages, les périodes et les filtres s’appliquent aussi à `GET /agenda/tasks`.

Les filtres actifs d’un espace sont comptés et peuvent être retirés individuellement. **Terminées masquées** est un choix de visibilité distinct, avec un bouton pour les afficher. Les tickets montrent leur statut ; date, priorité, statut et étiquettes ouvrent l’action correspondante. Les commandes de section ouvrent directement son formulaire ; **Ajouter une section** place le curseur dans le nouveau nom. Les boutons de colonne permettent de parcourir un tableau sur petit écran.

## Brouillons, clavier et petits écrans

Quitter un éditeur modifié, fermer un ajout rapide avec Échap, changer de vue, de langue ou se déconnecter demande confirmation si une saisie non enregistrée serait perdue. **Annuler** conserve le formulaire. Un rechargement déclenche l’avertissement natif du navigateur. Ces brouillons restent temporaires et ne sont pas stockés hors connexion. Une expiration de session retire toujours les données privées.

Les contrôles de tâche occupent au moins 44 × 44 px sans superposer leurs zones tactiles. La confirmation de clôture ne décale pas la liste ; le focus clavier passe à la tâche suivante, ou précédente en fin de liste. Les déplacements réorganisent les lignes avec une transition courte ; la réduction des mouvements désactive aussi l’animation JavaScript du glisser-déposer. Les annonces de déplacement utilisent le titre et la destination dans la langue du compte.

Les résultats globaux et chaque groupe de liste, d’agenda ou cellule de tableau commencent par 100 tâches. **Afficher plus** ajoute 100 tâches sans modifier le total ni le périmètre de sélection. Les données sont toujours chargées par pages API de 200 pour la synchronisation existante ; il n’y a pas de chargement serveur à la demande ni de garantie pour un volume illimité.

## Se connecter et créer un espace

Se connecter avec le compte créé par l'opérateur, puis choisir **Ouvrir** sur la carte **Tâches** de l’accueil ou de la bibliothèque. La page de connexion présente les champs **Identifiant** et **Mot de passe**, puis le bouton **Se connecter**. Les erreurs s’affichent dans le formulaire. La déconnexion se trouve à côté du profil. Une session expirée demande une nouvelle connexion ; les données déjà enregistrées restent conservées.

Un espace peut représenter Personnel, Travail ou un projet. **Nouvel espace** définit son nom, sa description, sa couleur et, si souhaité, son **Espace parent**. Les trois colonnes initiales sont À faire, En cours et Terminé. La création garde son formulaire visible pendant l’enregistrement, puis ouvre le nouvel espace. En cas d’erreur, la saisie est conservée. Les réglages `…` à côté du titre permettent de les adapter. L'icône près de **Mes espaces** permet de réordonner les espaces ayant le même parent avec les flèches.

### Choisir les couleurs

Les espaces, sections, colonnes et étiquettes proposent la même **grille de 16 couleurs** sur ordinateur et mobile, à la création comme à la modification. Cliquer ou toucher une case pour la sélectionner ; une coche indique le choix actuel. Au clavier, parcourir les cases avec Tab puis choisir avec Entrée ou Espace.

**Couleur personnalisée** ouvre le sélecteur libre du navigateur. Son apparence dépend de l’appareil, mais la grille proposée par LifeOS et ses couleurs restent identiques. Le code hexadécimal du choix est affiché à côté du sélecteur. Une couleur personnalisée existante est conservée, même si elle ne figure pas dans la grille. Choisir une couleur ne valide pas le formulaire : utiliser ensuite **Créer l’espace**, **Ajouter** ou **Enregistrer**. Après l’ajout d’une section, colonne ou étiquette, le formulaire de création retrouve sa couleur initiale.

Les couleurs sont enregistrées par les [API existantes](api.md#espaces-et-configuration) dans le champ `color` au format `#RRGGBB`, puis retrouvées sur les autres appareils après rechargement. La palette ne limite pas les valeurs acceptées ; aucun changement de données ni migration n’est nécessaire.

## Espaces parents et sous-espaces

Créer par exemple **Personnel → Voyages → Japon** en choisissant le parent dans **Nouvel espace**. La navigation affiche les enfants sous leur parent ; le chemin complet apparaît en haut de la page et dans les choix d'espace, y compris pour déplacer une tâche.

Pour déplacer un espace existant, ouvrir **Configurer l’espace → Espace**, choisir **Espace parent** puis **Enregistrer**. Choisir **Aucun — à la racine** pour le détacher. Ses sous-espaces le suivent. L'espace lui-même et ses descendants ne sont pas proposés comme parents, et le serveur refuse aussi ces cycles.

Chaque espace conserve ses propres tâches, sections, colonnes, étiquettes et préférences. Ouvrir un parent n'agrège pas les tâches de ses descendants. Le rattachement ne déplace pas les tâches et ne change ni leurs dates, ni leur historique. Plusieurs niveaux sont possibles sans limite métier de profondeur ; le retrait visuel est plafonné sur les arbres très profonds, avec le chemin complet toujours disponible.

## Voir les tâches du jour et les prochaines

**À venir**, dans la navigation, rassemble les échéances de tous les espaces actifs. C’est la vue ouverte par défaut sur `/tasks` ; un lien `?space=…` ouvre toujours l’espace indiqué. Les tâches sont regroupées par date, par ordre chronologique, avec le chemin complet de leur espace (parents inclus) et le nom de leur section. La visibilité liste/tableau d’une section ne masque rien dans cet agenda.

- **Aujourd’hui** : tâches datées du jour local.
- **Demain** : tâches du lendemain.
- **Semaine** : aujourd’hui et les six jours suivants, même à cheval sur deux semaines civiles.
- **Autre** (période personnalisée) : de 1 à 90 jours dès aujourd’hui ; saisir **Nombre de jours**, puis **Appliquer** (14 par défaut).

**Inclure les retards**, activé par défaut, ajoute un groupe séparé avec les tâches non terminées antérieures à aujourd’hui, quelle que soit la période. **Afficher les tâches terminées**, désactivé par défaut, montre les tâches terminées dont l’échéance appartient à la période ; les anciennes tâches terminées ne deviennent jamais des retards. La période, l’horizon et ces deux options sont enregistrés dans le compte, après rechargement et reconnexion.

Cliquer sur une tâche ouvre ses détails pour modifier sa date, consulter son historique, la déplacer ou l’archiver. La case permet de terminer ou rouvrir ; la liste se recharge ensuite. Le nom d’espace sur une tâche ramène à cet espace. Les tâches sans échéance et celles archivées (ou dans une section/espace archivé) sont exclues ; elles restent accessibles dans leurs espaces et archives.

Les dates utilisent le calendrier et le fuseau du navigateur. Une page ouverte se met à jour au passage à minuit et au retour dans l’onglet. Aucun rappel ou horaire n’est créé.

### Dates sur les tickets

Les listes, le kanban et l’agenda partagent le même affichage : **Hier**, **Aujourd’hui**, **Demain**, **Après-demain**, puis le nom du jour du troisième au sixième jour, ou une date courte. Une date courte affiche aussi l’année si elle diffère de celle du jour courant. Survoler la date donne sa forme complète, aussi annoncée aux lecteurs d’écran.

| Échéance d’une tâche ouverte | Couleur |
| --- | --- |
| Passée | Rouge et mention « En retard » |
| Aujourd’hui | Vert |
| Demain | Ocre |
| Dans 2 à 6 jours | Violet |
| Plus lointaine | Neutre |

Les tâches terminées gardent une date neutre, sans alerte de retard. Les couleurs s’adaptent aux thèmes clair et sombre ; le sens ne repose pas uniquement sur la couleur.

![Agenda : retrouver les échéances de tous ses espaces.](assets/screenshots/fr/tasks-agenda.png){ loading=lazy }

*Agenda : retrouver les échéances de tous ses espaces.*

## Sections, listes et lignes

**Ajouter une section** ouvre les réglages des sections. Choisir nom, couleur, description et visibilité :

- **Liste et tableau** : une liste à cocher et une ligne du kanban.
- **Liste uniquement** : une liste, absente du tableau.
- **Tableau uniquement** : une ligne du tableau, absente de la liste.

La zone **Sans section** apparaît lorsqu’elle contient des tâches ou que l’espace est vide ; l’éditeur permet toujours de créer une tâche sans section. Une section masquée dans une vue conserve toutes ses tâches. Les flèches dans les réglages changent l'ordre des sections.

| Section / statut | À faire | En cours | Terminé |
| --- | --- | --- | --- |
| Maison | Réparer une lampe | Ranger le bureau | Installer l'étagère |
| Administratif | Classer les factures | Préparer un dossier | Envoyer le formulaire |

Les **colonnes** sont les statuts : changer de ligne change la section ; changer de colonne change le statut. L'onglet Colonnes permet de créer, renommer, colorer et réordonner les statuts. Cocher « Les tâches de cette colonne sont terminées » définit le sens du statut, pas seulement son apparence.

Un espace garde au moins une colonne ouverte et une terminée. Le type d'une colonne utilisée ne peut pas changer : créer la colonne voulue puis déplacer les tâches. Pour retirer une colonne utilisée, choisir un remplacement du même type ; cela préserve les résolutions existantes.

![Liste : les sections regroupent les tâches et leurs échéances.](assets/screenshots/fr/tasks-list.png){ loading=lazy }

*Liste : les sections regroupent les tâches et leurs échéances.*

## Créer et modifier une tâche

**Nouvelle tâche** ou **Ajouter une tâche** ouvre l'éditeur. L'ajout rapide dans une liste ou une cellule utilise directement sa section et son statut. Sur ordinateur, valider le titre de l’ajout rapide avec **Entrée** vide le champ et y conserve le curseur pour saisir la tâche suivante, dans la même section et le même statut. **Échap** referme cet ajout après confirmation si le titre a changé. Une tâche comporte titre, description, priorité de P1 urgente à P4 sans priorité, échéance facultative et étiquettes.

Cliquer sur le titre ouvre les détails. Le bouton `…` et le clic droit sur une tâche ouvrent le même menu : **Terminer** ou **Rouvrir**, **Modifier**, **Replanifier**, **Déplacer**, **Priorité**, **Statut**, **Étiquettes**, **Dupliquer**, **Sélectionner** et **Archiver**. Les actions dépendent de l’état des tâches ; les archives proposent **Restaurer**. Ce menu existe en liste, tableau et agenda. Il se ferme au clic extérieur ou avec Échap ; les flèches permettent de parcourir ses actions au clavier. Les noms d’étiquettes sont propres à chaque espace ; elles se créent dans ses réglages puis se sélectionnent dans la tâche.

**Dupliquer** crée une tâche ouverte dans le même espace et la même section, en fin de liste. Le titre, la description, la priorité, les étiquettes, l’échéance et la récurrence sont copiés. La copie commence son propre historique et son compteur de résolutions à zéro. L’original reste inchangé.

**Archiver** demande confirmation puis retire la tâche des vues actives en l’archivant. Elle reste restaurable dans **Archives des tâches** ou **Réglages de l’espace → Archives**, avec ses dates et son historique. **Annuler l’archivage** restaure le dernier lot archivé si ses versions sont toujours valides.

### Raccourcis de replanification

Dans **Replanifier**, seul ou après une sélection, et dans le calendrier de l’éditeur :

- **Ce week-end** choisit le samedi à venir, aujourd’hui si vous êtes samedi et le samedi suivant si vous êtes dimanche.
- **Semaine prochaine** choisit le lundi strictement suivant, y compris si vous êtes déjà lundi.
- **Prochaine occurrence** est proposé pour les tâches récurrentes ouvertes (toutes les tâches d’une sélection doivent l’être). Chaque tâche avance à la première date autorisée strictement après son échéance actuelle et aujourd’hui dans le fuseau de sa récurrence. En mode « après résolution », l’intervalle repart de la plus tardive de ces deux dates.

Les raccourcis samedi/lundi suivent la date locale du navigateur et affichent leur date cible. Choisir un raccourci dans **Replanifier** prépare le choix ; validez avec **Replanifier**. Dans l’éditeur, enregistrez ensuite la tâche. Choisir une date au calendrier remplace le choix de prochaine occurrence.

Une replanification ne termine pas la tâche : règle, ancre, compteur de résolutions et historique sont conservés, sans points de résolution. Les exclusions, la date de fin et les limites sont respectées ; une date impossible, comme le 31 février, est sautée. Sans prochaine occurrence disponible, l’API refuse le changement et l’interface affiche l’erreur. Un lot est entièrement annulé si l’une des tâches échoue. Les tâches ordinaires et les sélections mixtes conservent les raccourcis de date.

![Replanifier une tâche récurrente avec les raccourcis de date.](assets/screenshots/fr/tasks-reschedule.png){ loading=lazy }

### Sélectionner plusieurs tâches

- **Ordinateur :** maintenir le clic gauche et dessiner un rectangle en partant du fond de la vue, en dehors des cartes et des commandes. Un départ sur une tâche est réservé au déplacement, pas au rectangle. Dans **À venir**, le rectangle peut aussi démarrer dans les marges à gauche ou à droite des tâches, et traverser plusieurs groupes de dates. Le cadre sélectionne les tâches visibles qu’il rencontre. Approcher du bord fait défiler la vue ; Ctrl, ⌘ ou Maj pendant le départ conserve la sélection précédente.
- **Mobile :** maintenir le doigt environ une demi-seconde sur une tâche, puis toucher les autres pour les ajouter ou les retirer de la sélection. Un mouvement avant ce délai reste un défilement normal.
- **Clavier ou commande explicite :** choisir **Sélectionner** au-dessus des tâches ou dans leur menu, puis utiliser les cases de sélection. En mode sélection, toucher un titre sélectionne la tâche sans ouvrir son éditeur.

La barre affiche le nombre sélectionné et propose **Terminer/Rouvrir**, **Replanifier**, **Déplacer**, **Autres actions** et **Tout désélectionner**. **Autres actions** donne accès aux priorités, statuts, étiquettes, duplication et archivage. Échap quitte également la sélection. Replanifier applique une date commune (ou retire la date si aucune tâche n’est récurrente), en conservant règles et compteurs. Déplacer choisit un espace et une section, place les tâches en fin de section et préserve leur état ouvert/terminé, leurs dates de résolution et leurs étiquettes. Archiver conserve le lot après confirmation. Terminer valide une seule occurrence de chaque tâche récurrente ; les tâches déjà terminées ne changent pas. Rouvrir garde les événements passés. Le statut est choisi pour chaque espace ; les étiquettes peuvent être ajoutées ou retirées par espace sans remplacer les autres. Dupliquer crée une copie indépendante de chaque tâche.

![Sélectionner plusieurs dates dans À venir en dessinant un rectangle depuis la marge.](assets/screenshots/fr/tasks-agenda-selection.png){ loading=lazy }

Un lot comporte au plus 500 tâches. Au-delà, **Limiter aux 500 premières** réduit explicitement la sélection avant l’action. Les opérations sont atomiques : une version périmée, une destination invalide ou une date incompatible avec une récurrence annule le lot entier. En cas d’échec, le message de synchronisation permet de recharger les données ; vérifier les versions et refaire la sélection avant de renouveler l’action. Un échec de chargement des destinations garde le dialogue ouvert avec **Réessayer**. La sélection est temporaire et limitée aux tâches de la vue : changer d’espace remet la sélection à zéro ; les changements de période ou de filtre retirent les tâches devenues invisibles. Aucun geste de sélection n’écrit de données. **Tout sélectionner** inclut tous les résultats, même ceux restant à afficher ; **Sélectionner cette section** ajoute son groupe. Maj-clic sélectionne un intervalle. Ctrl/⌘ A sélectionne tous les résultats en mode sélection, hors champ de saisie. Le clic droit ou les trois points d’une tâche sélectionnée appliquent le menu à toute la sélection, dont le nombre est indiqué ; une tâche hors sélection garde ses actions individuelles.

Cocher termine la tâche dans le premier statut terminé de l'ordre configuré. Décocher la rouvre dans le premier statut ouvert. Déplacer une carte vers une colonne terminée produit le même effet. **Historique** montre créations, modifications, déplacements, résolutions, réouvertures et archives ; les anciennes résolutions restent présentes.

## Dates et récurrences

Dans le titre de l’éditeur **et dans l’ajout rapide**, écrire par exemple :

| Saisie | Résultat |
| --- | --- |
| `Acheter du pain demain` | « Acheter du pain », échéance demain |
| `Appeler Léa après-demain` | Échéance dans deux jours |
| `Préparer le voyage 25 décembre` | Prochain 25 décembre |
| `Courir tous les lundis et jeudis` | Deux jours choisis chaque semaine |
| `Arroser tous les 3 jours après résolution` | Un délai de trois jours après chaque résolution |
| `Budget tous les 15 du mois` | Le 15 de chaque mois |
| `Bilan chaque dernier vendredi du mois` | Le dernier vendredi mensuel |
| `Lire tous les jours à partir de demain pour 5 fois` | Cinq résolutions à partir de demain |

La détection apparaît sous le titre avant l’enregistrement et met à jour le bouton d’échéance. Les mots reconnus sont retirés du titre seulement à la sauvegarde. Le bouton **Garder ces mots dans le titre** désactive cette interprétation pour la saisie actuelle ; modifier le texte relance la reconnaissance. On peut aussi entourer une expression de guillemets doubles ou français (`Lire « demain »`). Ouvrir une tâche existante ne réinterprète pas son titre tant qu’on ne le modifie pas.

### Composer les raccourcis français

Combiner **un rythme**, **une sélection de jours**, puis éventuellement **un début**, **une fin** et **des exceptions**. Les clauses peuvent changer d’ordre : `tous les mercredis toutes les trois semaines` et `toutes les trois semaines le mercredi` produisent les mêmes dates. Regrouper les clauses dans une expression continue, avant ou après le reste du titre. Les mots métier et les numéros de dossier restent dans le titre.

Les nombres acceptent les chiffres ou les lettres, avec espaces ou traits d’union : `deux`, `vingt et un`, `vingt-et-une`, `soixante-douze`, `quatre-vingt-dix-neuf`, `deux cent vingt et un`, `mille`. Les variantes `septante`, `huitante`, `octante` et `nonante` sont aussi reconnues. Les mêmes nombres servent aux intervalles, jours du mois, durées et nombres de résolutions ; les limites de chaque réglage restent appliquées. Accents, majuscules, espaces insécables et apostrophes typographiques sont acceptés.

La saisie « S’occuper des plantes tous les vendredis » conserve le titre « S’occuper des plantes » et programme chaque vendredi. L’article « des » reste dans le titre ; « dès » introduit une date de début. Sans accent, « des » est accepté comme borne lorsqu’une date le suit (par exemple « des demain »).

| Élément | Exemples combinables |
| --- | --- |
| Intervalle | `tous les deux jours`, `toutes les deux semaines`, `tous les mois`, `tous les trois ans` |
| Alternance | `un jour sur deux`, `une semaine sur trois`, `un mercredi sur trois` |
| Périodes usuelles | `chaque trimestre`, `tous les deux semestres`, `toutes les quinzaines`, `mensuellement`, `annuellement` |
| Jours hebdomadaires | `tous les lundis et jeudis`, `du lundi au vendredi`, `du vendredi au lundi`, `les week-ends` |
| Jours du mois | `tous les 21 du mois`, `les 1er et 21 de chaque mois`, `tous les mois du 1 au 5` |
| Positions | `le premier et le troisième mardi de chaque trimestre`, `le premier lundi et le dernier vendredi de chaque mois`, `chaque avant-dernier dimanche du mois` |
| Groupes de positions | `les deux derniers jours du mois`, `le dernier jour ouvré de chaque mois`, `les deux derniers jours ouvrés du mois` |
| Début ou fin de période | `chaque fin de mois`, `tous les débuts d’année`, `chaque début de semaine` (lundi), `chaque fin de semaine` (dimanche) |
| Mois et année | `les premiers lundis de janvier et juillet chaque année`, `tous les 1 et 15 janvier et juillet`, `tous les mois pairs le quinze`, `chaque centième jour de l’année` |
| Semaines ISO | `les semaines impaires le mercredi`, `les semaines numéros 2 et 10 le lundi` ; la parité suit le numéro ISO, y compris autour du nouvel an |
| Début | `à partir de demain`, `dès lundi`, `à compter du 21 janvier 2027` |
| Fin | `jusqu’au 31 décembre 2027`, `pour cinq fois`, `pendant trois mois`, `du 1 janvier 2027 au 31 mars 2027` |
| Exceptions | `sauf le week-end`, `sauf les lundis`, `sauf en août`, `sauf le 25 décembre`, `sauf du 24/12/2027 au 31/12/2027` |
| Délai après résolution | `tous les trois jours après résolution`, `un mois sur deux après chaque réalisation` |

`Deux fois par semaine` nécessite des jours explicites : `deux fois par semaine le lundi et le jeudi`. Le nombre doit correspondre à la sélection. De même, `deux fois par mois les 1er et 21` ou `deux fois par an les 1er janvier et 1er juillet`. `Une fois toutes les trois semaines le mercredi` définit un rythme, pas une série limitée à une résolution. Les dates inexistantes et exclusions peuvent réduire le nombre effectif d’occurrences dans une période ; l’aperçu le montre.

Exemple complet : `Préparer le bilan tous les mercredis toutes les trois semaines à partir du 1 janvier 2027 pour quatre fois sauf le 27 janvier 2027` donne les 6 janvier, 17 février, 10 mars et 31 mars. Sans début explicite, la date locale du navigateur sert de borne initiale. Lorsqu’un intervalle est associé à des jours précis, la première date compatible fixe la phase : un mercredi toutes les trois semaines commence au prochain mercredi du calendrier, puis avance de trois semaines. Les exceptions ne déplacent pas cette phase. Par exemple, `tous les trois jours sauf le week-end` retire les samedis et dimanches du rythme initial sans repartir du lundi suivant. Une date annuelle ne devient pas mensuelle lorsqu’on exclut un mois.

Les jours et mois exclus filtrent les candidats avant les positions : `le dernier jour ouvré du mois sauf les vendredis` retient le dernier jour du lundi au jeudi. Les **dates** exclues sont retirées après le choix des positions : exclure la date du dernier jour ouvré supprime cette occurrence sans la remplacer par la veille.

Une durée de trois mois court depuis le début demandé jusqu’à la veille de cette date trois mois plus tard ; une fin écrite avec `jusqu’au` est incluse. Les dates sans année désignent leur prochaine occurrence à partir du début pour les fins et exceptions. Une fin par durée/date ne se combine pas avec une fin par nombre de résolutions. Le compteur porte toujours sur les résolutions, pas sur les retards sautés.

La détection montre les trois prochaines dates. **Les raccourcis en français** ouvre l’aide dans le titre et le planificateur ; dans ce dernier, cliquer un exemple le place dans le champ à interpréter. L’analyse et l’aperçu passent par le serveur, comme les réglages manuels.

Pendant une saisie comme `tous les mercredis toutes les trois`, aucune partie du calendrier n’est appliquée. Une explication demande de compléter le rythme. Deux intervalles contradictoires, une sélection entièrement exclue ou une date impossible sont également expliqués. Corriger la saisie, choisir le calendrier manuellement ou cliquer **Garder le texte** pour enregistrer les mots tels quels. Un texte ordinaire comme `Acheter les trois pommes` reste littéral.

Une tâche conserve une seule règle calendaire. Des calendriers indépendants tels que `tous les 1er janvier et 15 juillet` ne sont pas transformés en quatre dates par croisement : l’analyse demande des tâches distinctes. Mélanger des jours avec et sans position (`les lundis et le dernier vendredi du mois`), ou une position dans l’année avec un mois exclu (`le premier lundi de chaque année sauf en août`), demande également des calendriers distincts ou une sélection plus précise. Même refus explicite pour `deux jours sur trois`, un intervalle comptant les seuls jours ouvrés, les heures/minutes, les jours fériés automatiques ou les expressions ambiguës telles que `bimensuel`. Ces cas n’appliquent jamais silencieusement une règle plus simple. Les répétitions calendaires usuelles et leurs compositions ci-dessus restent disponibles sans service d’IA.

### Utiliser le planificateur

Le planificateur **Échéance et récurrence** propose :

- **Date** : aujourd’hui, demain, lundi prochain, calendrier ou saisie `25/12/2026`/`2026-12-25`. Les flèches parcourent les jours, Début/Fin la semaine, Page précédente/suivante le mois et Entrée choisit le jour. Échap referme d’abord le calendrier et rend le focus au bouton.
- **Répéter** : intervalle de 1 à 1000 jours, semaines, mois ou années ; plusieurs jours hebdomadaires ; un ou plusieurs jours du mois (par exemple `1,15,-1`) ; premier, deuxième, dernier ou avant-dernier jour de semaine ; dernier jour ouvré (lundi–vendredi) ; plusieurs mois annuels.
- **Fin** : jamais, une date incluse ou un nombre de résolutions incluant la première. Les occurrences sautées pour retard ou exclusion ne comptent pas comme résolues.
- **Exceptions et réglages avancés** : dates exclues, fuseau horaire et règle calendaire RRULE pour des combinaisons plus spécifiques (positions, semaines ou jours de l’année). Un aperçu serveur vérifie les réglages avant **Appliquer la récurrence**.

Choisir une date ou appliquer la règle, puis enregistrer la tâche. Tant que le planificateur est ouvert, le bouton de sauvegarde attend cette sélection ; recliquer son bouton le referme en abandonnant les changements non appliqués. **Ne plus répéter** conserve la date en cours ; **Sans échéance ni récurrence** retire les deux. Une série exige toujours une échéance.

**Calendrier fixe** conserve son ancre : terminer une tâche en retard prépare la première date du calendrier strictement après l’échéance et le jour local de résolution. Les retards intermédiaires ne génèrent pas de fausses résolutions. **Après résolution** calcule le prochain délai depuis le jour où la tâche est effectivement terminée ; ce mode utilise un simple intervalle, sans jours de semaine imposés. Son aperçu suppose les résolutions aux dates prévues et reste indicatif. Le fuseau initial est celui du navigateur ; le changer dans les réglages permet de garder un calendrier stable en voyage.

Les dates inexistantes sont sautées : le 31 mensuel passe de janvier à mars, le 29 février annuel attend une année bissextile. Utiliser **dernier jour** (`-1`) pour couvrir tous les mois. Dans les raccourcis, **jours ouvrés** sélectionne lundi–vendredi et **jours ouvrables** lundi–samedi ; les week-ends sélectionnent samedi–dimanche. Ces sélections n’intègrent pas automatiquement les jours fériés ni les horaires d’une entreprise ; ajouter les dates d’exception. Voir la [distinction usuelle des termes](https://www.service-public.gouv.fr/particuliers/vosdroits/F35697). Les règles déjà enregistrées conservent leurs jours sans réinterprétation.

Cocher une tâche récurrente résout son occurrence et la remet dans son statut ouvert avec sa prochaine date. Changer son statut ou la déplacer dans une colonne terminée produit le même résultat. La dernière occurrence reste terminée. Le message confirme la prochaine date et **Annuler la résolution** restaure la date précédente tant qu’aucune nouvelle modification n’est intervenue. L’historique conserve la résolution et son annulation, sans effacer de données.

Modifier uniquement la date reporte l’occurrence en cours en conservant l’ancre. Modifier la règle recommence son compteur de résolutions, en conservant tous les événements passés. Une règle réappliquée à l’identique conserve la date en cours. Archiver/restaurer conserve règle, compteur, date et historique ; rien ne s’exécute en arrière-plan. Les listes, le kanban et l’agenda présentent l’occurrence courante, pas une copie de toutes les dates futures.

La reconnaissance est déterministe et française, sans appel à un service d’IA : une expression inconnue reste du texte. Les échéances restent des jours calendaires : les répétitions à l’heure/minute, notifications et calendriers de jours fériés ne font pas partie de cette fonction.

## Déplacer et ordonner

En **ordre manuel**, sur ordinateur, saisir le titre, le corps ou la poignée d’une tâche puis la déposer sur une carte pour la placer avant, ou dans une cellule pour l'ajouter à la fin. Le tableau accepte les déplacements entre colonnes et lignes. La liste permet de changer l'ordre et la section sans changer le statut.

Déposer une tâche sur un **autre espace dans la navigation** la place à la fin de **Sans section** dans cet espace. Son état ouvert/terminé est conservé dans le premier statut compatible ; les étiquettes et l’historique suivent la tâche. Relâcher hors d’une cible ou appuyer sur **Échap** annule le geste. Sur mobile, la poignée reste la zone de glisser-déposer.

L'action **Déplacer et réordonner** dans les détails propose les mêmes réglages sans glisser-déposer, y compris vers un autre espace. Choisir espace, section, statut et position. Les étiquettes sont reprises dans l'espace cible ; l'historique suit la tâche.

Le clavier permet de parcourir les actions, de fermer un dialogue avec Échap et d'utiliser les flèches dans les onglets de réglages. Une poignée prend la tâche avec Espace, la déplace avec les flèches et la dépose avec Espace ; la commande de déplacement reste l'alternative précise, également sur mobile.

![Tableau : les sections forment les lignes et les statuts les colonnes.](assets/screenshots/fr/tasks-board.png){ loading=lazy }

*Tableau : les sections forment les lignes et les statuts les colonnes.*

## Affichage et filtres

**Liste / Tableau** change la disposition. **Filtres** sélectionne statut, priorité, étiquette et échéance. La recherche porte sur le titre et la description (`Ctrl+K` ou `⌘K` donne le focus). **Afficher** choisit densité, tâches terminées et tri manuel, priorité ou échéance.

À chaque ouverture ou rechargement de la page, les tâches terminées sont masquées dans tous les espaces, en liste comme en tableau, même si elles étaient affichées auparavant. **Afficher → Afficher les tâches terminées** permet de les consulter dans l’espace courant jusqu’au prochain rechargement. Ce choix reste actif quand on change d’espace puis revient, pendant cette consultation. **Effacer les filtres** permet également de tout afficher. Les dates et l’historique des tâches sont conservés.

Un tri automatique désactive les poignées ; le message au-dessus des tâches permet de revenir à l'ordre manuel. Les autres réglages sont conservés par espace, après rechargement et reconnexion. Une recherche active peut masquer une nouvelle tâche qui ne lui correspond pas : effacer les filtres pour tout retrouver. Les options de la vue **À venir** restent enregistrées séparément.

Le thème, sous la navigation, suit le système ou impose clair/sombre. Il est enregistré dans le compte. Sur mobile, le bouton de menu ouvre un panneau latéral ; le focus reste dans ce panneau jusqu’à sa fermeture. Le tableau défile horizontalement dans sa zone. Les commandes et champs sont adaptés aux petits écrans ; la barre d’actions groupées reste accessible en bas de l’écran. Les animations respectent le réglage système de réduction des mouvements.

### Saisir et cocher sur mobile

Cocher une tâche actualise les résultats en gardant la liste affichée et sa position, même pendant une connexion lente. Une tâche terminée peut disparaître si les filtres la masquent ; une récurrence peut passer à une autre date. En cas d’échec d’actualisation, les derniers résultats restent visibles et **Réessayer** relance leur lecture.

Les champs de saisie, descriptions et sélecteurs utilisent une taille de texte adaptée au mobile pour éviter le zoom automatique habituel à la saisie. Le zoom volontaire reste disponible. Quand le navigateur signale l’espace occupé par le clavier, la vue et les dialogues s’y adaptent ; un champ masqué est remonté dans la zone visible. Vous pouvez continuer à faire défiler librement et les brouillons restent en place. Les navigateurs et claviers flottants qui ne signalent pas leur emprise gardent leur comportement natif. Ces adaptations ne changent pas la présentation des champs sur ordinateur.

Dans **Configurer l’espace → Sections**, le champ de la section en cours reste visible au-dessus du clavier, y compris pour la deuxième section, les suivantes et l’ajout en bas du formulaire. Le dialogue suit aussi les déplacements tardifs du navigateur. Faire défiler au doigt garde la priorité ; reprendre la saisie ramène le champ actif à l’écran sans effacer le texte.

## Archiver et restaurer

Archiver une tâche dans ses détails. L'onglet **Archives** des réglages restaure tâches et sections. Restaurer d'abord une section archivée, puis ses tâches archivées individuellement si nécessaire. Une tâche seulement masquée par l'archive de sa section redevient visible avec celle-ci.

Les réglages de l'espace permettent de l'archiver. Le bouton **Archiver** ouvre une confirmation du navigateur qui nomme l’espace et indique que ses tâches seront masquées des vues actives. **Annuler** conserve l’espace et ses tâches sans enregistrer de changement. **Archives des espaces** dans la navigation permet de le restaurer. Aucune de ces opérations ne termine une tâche ni n'efface son historique.

Avant d'archiver un espace parent, archiver ou déplacer ses sous-espaces actifs. L'archivage n'est pas automatique en cascade. Dans **Archives des espaces**, restaurer d'abord le parent, puis les enfants souhaités : le bouton d'un enfant reste désactivé tant que son parent est archivé. Un nouvel espace ou un déplacement ne peut pas cibler un parent archivé.

## Erreurs et limites

Un échec de sauvegarde affiche un message et conserve le formulaire. Si la tâche a changé dans un autre onglet, le serveur refuse l'édition : **Recharger la tâche enregistrée** récupère la version actuelle ; recopier au préalable toute saisie à conserver. Les actions d'ordre ou de déplacement nécessitent également une version actuelle.

La synchronisation entre onglets n'est pas instantanée : recharger pour consulter les changements externes. Aucun mode hors connexion, partage, rappel, pièce jointe ou tableau statistique n'est inclus. Toutes les fonctions présentées sont accessibles par [API](api.md).

## Utiliser Tâches en anglais

Choisir **English** dans **Langue** traduit l’interface, l’aide et les messages. La reconnaissance suit ce choix : `Read tomorrow`, `Run every Monday and Thursday`, `Check every last business day of the month`, `Read every day for five times except tomorrow`. Les dates numériques sont jour/mois/année ; le format ISO est accepté. Les heures et jours fériés ne sont pas interprétés. Toujours vérifier l’aperçu ou garder le texte littéral.

Les titres, espaces, sections, étiquettes et statuts enregistrés ne sont jamais traduits automatiquement. Les nouveaux espaces initialisent **To do / In progress / Done** en anglais ; changer la langue ne renomme pas les colonnes existantes. Les échéances, règles, compteurs et événements restent identiques. Voir [Langues](internationalisation.md) et le [guide anglais](en/taches.md).


## Progression et quêtes

Le badge en haut à droite affiche votre niveau, titre et série. Ouvrez-le pour consulter les quêtes les plus proches ; le mur complet et le journal sont dans Habitudes → Réussites. [Barèmes, 60 quêtes et règles de séries](progression.md).

## Présentation épurée

La vue À venir utilise une colonne centrée : les métadonnées restent sous le titre de chaque tâche, avec des lignes de hauteur minimale homogène. Les chemins longs sont abrégés visuellement et restent accessibles par leur lien. « Rechercher et filtrer » ouvre les champs masqués par défaut ; un compteur indique les filtres actifs, conservés même si le panneau est fermé. Dans un espace, « Filtrer cet espace » révèle la recherche locale. La recherche globale affiche directement son champ après la commande Rechercher ou Ctrl/⌘K.

La navigation conserve Ajouter, À venir et Rechercher. Le bouton à trois points « Autres vues des tâches » donne accès à Toutes les tâches, Sans échéance et Archives des tâches. Échap referme le panneau ou le menu avec retour du focus. Les confirmations de clôture restent compactes et proposent Annuler ainsi qu’une fermeture, sans déplacer la liste.

Les préférences sont réunies dans les [réglages généraux](settings.md). Le lien Réglages de l’application ouvre sa section ; fuseau de progression et vacances se trouvent dans Général, jours d’utilisation dans chaque application.

![Ouvrir Réglages pour adapter les préférences et les jours d’utilisation de cette application.](assets/screenshots/fr/tasks-settings.png){ loading=lazy }

*Ouvrir Réglages pour adapter les préférences et les jours d’utilisation de cette application.*

## Importer plusieurs tâches

Dans un espace, choisissez **Afficher → Importer des tâches**. Collez une tâche par ligne (les lignes vides sont ignorées), ou sélectionnez JSON et collez un tableau d’objets contenant `title` et les autres champs de création de l’[API](api.md#import-de-taches). Choisissez éventuellement une section. L’import accepte 1 à 100 tâches et le champ de collage 200 000 caractères. Les titres sont littéraux : « demain » reste dans le titre ; utilisez `due_date` et `recurrence` en JSON pour planifier.

**Vérifier l’import** présente la destination, le nombre et toutes les entrées ; **Modifier le lot** permet de corriger avant de confirmer. Un `section_id` JSON explicite remplace la section choisie ; `workspace_id`, s’il est présent, doit correspondre à l’espace affiché. La validation serveur reste l’autorité pour les dates, statuts, étiquettes et références. Une tâche invalide annule tout le lot ; le brouillon reste disponible pour correction. Les titres identiques créent des tâches distinctes. Aucun import ni nouvel envoi n’est relancé automatiquement après erreur réseau : vérifiez la liste avant de réessayer si la réponse a été perdue.

Au clavier, **Vérifier l’import** place le focus sur le titre de l’aperçu ; Tab rejoint sa liste défilante. **Modifier le lot** replace le focus dans le texte conservé. Échap garde la protection du brouillon ; une fermeture confirmée rend le focus au bouton **Importer des tâches**.

![Aperçu d’import, accessible au clavier avant confirmation.](assets/screenshots/fr/tasks-import.png)

Chaque tâche reçoit son identifiant, ses dates, sa version et son historique habituels. Désactiver/réactiver Tâches et sauvegarder/restaurer préservent ces tâches comme les créations unitaires. Aucun fichier ou stockage navigateur permanent n’est ajouté.

## Tâches dans Life AI

Vous pouvez gérer espaces, sections et tâches par texte ou dans les cartes interactives de [Life AI](assistant.md#gerer-taches-dans-life-ai), avec résolution, récurrences, édition, archivage/restauration et sélection groupée. Les cartes restent compactes et peuvent être agrandies. Les API, dates et historiques sont communs aux deux interfaces.

## Planifier dans Agenda

Lorsque **Agenda** est activé, **Planifier** dans le détail ou le menu d’une tâche ouvre le calendrier. Choisir un bloc existant ou en créer un assigne la référence à ce créneau précis sans dupliquer la tâche, modifier son échéance ou recopier son historique. L’achèvement depuis Agenda suit le même cycle que dans Tâches, y compris les récurrences. Le lien inverse ouvre le détail même si la tâche est terminée ou masquée par les filtres. [Guide Agenda](agenda.md).

![Agenda — Planifier / Schedule](assets/screenshots/fr/agenda-plan-task.png)
