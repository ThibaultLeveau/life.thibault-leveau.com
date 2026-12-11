# Agenda

Agenda réserve du temps pour vos rendez-vous et votre travail sur `/agenda`. Activez **Agenda** dans la bibliothèque des applications. Il est désactivé par défaut ; sa désactivation conserve toutes les séries, exceptions et assignations. La vue **À venir** de Tâches reste consacrée aux échéances.

Le lien **Réglages** ouvre la section Agenda des réglages communs. Agenda utilise les préférences générales et n’attribue pas de progression ; le fuseau se choisit pour chaque entrée.

## Semaine ou journée

La vue **Semaine** affiche sept colonnes horaires. **Jour** est sélectionné à la première ouverture sur mobile. Choisissez une date, utilisez les flèches ou **Aujourd’hui**. Cliquer sur l’en-tête d’un jour ouvre sa journée. La grille défile verticalement ; la semaine peut défiler horizontalement sur petit écran.

![Vue semaine avec rendez-vous et bloc de travail, compte fictif](assets/screenshots/fr/agenda-week.png)

**Ajouter**, ou un créneau libre de la grille, ouvre une entrée. Renseignez titre, type, date, heures de début et de fin, et fuseau IANA, par exemple `Europe/Paris`. Une entrée reste dans une seule journée, à la minute près ; la fin doit suivre le début. Les horaires sont affichés dans le fuseau de chaque entrée, indiqué dans ses détails, sans conversion vers le fuseau du téléphone. Les chevauchements sont autorisés et présentés côte à côte.

## Rendez-vous et blocs de travail

Un **rendez-vous** réserve un créneau. Un **bloc de travail** peut en plus contenir des tâches existantes. Ouvrez-le pour rechercher les tâches de tous vos espaces actifs, les assigner, les ouvrir dans Tâches, les terminer ou les retirer. Les titres, espaces et états sont relus dans Tâches à chaque lecture ; revenir à l’onglet actualise aussi les données.

![Tâches assignées à une occurrence, compte fictif](assets/screenshots/fr/agenda-block.png)

L’achèvement utilise exactement le cycle de Tâches, son historique et sa progression. Une tâche récurrente avance à sa prochaine échéance selon ses règles : un message le précise et la référence peut donc apparaître ouverte à nouveau. Retirer une tâche du bloc ne modifie pas cette tâche. Supprimer un bloc ne supprime jamais les tâches.

Depuis le détail ou le menu d’une tâche, **Planifier** ouvre Agenda avec cette référence. Choisissez un bloc existant ou **Nouveau bloc**. Une nouvelle entrée et son assignation sont enregistrées ensemble. L’action est proposée quand Agenda est activé. Aucun titre ni brouillon privé n’est placé dans l’URL.

## Répétitions et portée

Choisissez **Chaque jour**, **Chaque semaine** avec un ou plusieurs jours, ou **Chaque mois** au même jour du mois, avec une date de fin inclusive facultative. Pour une semaine, le jour de départ doit faire partie des jours sélectionnés. Un mois sans le jour demandé est sauté : le 31 janvier est suivi du 31 mars.

Une série « lundi, 9 h–11 h, Europe/Paris » garde 9 h–11 h au changement d’heure. Une heure locale inexistante au passage à l’heure d’été est refusée pour une saisie explicite ; l’occurrence correspondante d’une série est sautée. Une heure répétée à l’automne utilise son premier passage.

**Les tâches appartiennent à une occurrence précise.** Deux tâches assignées au lundi 23 mars restent sur ce créneau ; le lundi suivant est vide. Une récurrence ne duplique ni les tâches ni leurs liens.

Pour modifier ou supprimer une entrée répétée, choisissez **Cette occurrence** ou **Toute la série**. Une modification isolée conserve sa date d’origine et ses liens même si elle change de jour ou d’heure. Déplacer la série décale également les occurrences personnalisées et leurs liens du même nombre de jours. Les champs modifiés sur la série s’appliquent aux exceptions ; les autres personnalisations restent conservées. Un changement de cadence ou de fin conserve comme exceptions les occurrences déjà personnalisées ou assignées qui sortent de la nouvelle règle. Elles restent éditables et supprimables individuellement, même après l’arrêt de la répétition. Les occurrences annulées ne réapparaissent pas.

## Mobile, erreurs et conservation

![Vue jour mobile en thème sombre, compte fictif](assets/screenshots/fr/agenda-mobile.png)

Le menu, le pied de page, la documentation FR/EN et les préférences clair/sombre/système sont communs aux applications. Les dialogues sont utilisables au clavier, avec retour du focus. Un brouillon non enregistré est protégé lors de la fermeture, du retour navigateur, du changement de langue ou de la déconnexion. Une erreur conserve les champs ; **Réessayer** ou **Actualiser ce bloc** recharge la ressource concernée. Un conflit de version exige une relecture avant de réappliquer le changement.

Si Tâches est désactivé, Agenda conserve les références mais masque leur contenu et bloque recherche et achèvement. Réactiver Tâches retrouve leurs états actuels. Les tâches archivées déjà liées restent lisibles mais ne peuvent pas être nouvellement assignées ni terminées. Aucune copie métier n’est stockée dans le navigateur.

## Limites disponibles

Par compte : 1 000 entrées/séries, 10 000 occurrences matérialisées (personnalisations, annulations ou assignations), 100 tâches par occurrence. L’API accepte une fenêtre de 1 à 62 jours, au plus 2 000 occurrences retournées ; l’interface utilise un jour ou une semaine. Les dates vont de 1900 à 9998. Une série sans fin est calculée à la demande, sans créer toutes ses occurrences.

Pas de synchronisation Google/Outlook, notification, import ICS, déplacement par glisser-déposer, bloc traversant minuit ou planification automatique par IA dans cette version. Les opérations manuelles de Life AI demandent une confirmation avant écriture. Réserver du temps n’attribue pas de points.

Voir [l’API](agenda-api.md), [les données](donnees.md#agenda) et [la sauvegarde/restauration](sauvegardes.md#agenda).
