# ADR 013 — Agenda et ressources planifiables

**Statut :** accepté par Thibault le 11 décembre 2026.

**Accord :** « Ok », en réponse à la demande explicite d’approbation du fournisseur reliant Agenda à Tâches, [consigné dans l’issue #164](https://github.com/ThibaultLeveau/life.thibault-leveau.com/issues/164#issuecomment-7630264937) avant implémentation.

## Décision

Ajouter `agenda`, dixième application, sur `/agenda`, désactivée par défaut. Réutiliser FastAPI, React, PostgreSQL, les sessions, CSRF, transactions, registres et composants communs. Agenda possède ses entrées, récurrences, exceptions et assignations. La vue À venir de Tâches, ses routes historiques `/agenda/view` et `/agenda/tasks` et sa table de préférences restent inchangées.

Étendre le manifeste backend par un fournisseur optionnel `resources`. Les contrats neutres et la vérification d’activation restent dans `platform/integrations`. Le fournisseur Tâches appartient à `apps/tasks` : recherche, résolution des références et achèvement réutilisent ses services, contrôles de propriétaire, versions, événements et progression. Agenda reçoit le registre injecté ; aucun import ou accès aux tables d’un autre métier. Les opérations utilisent la transaction de la requête et le verrou propriétaire existants.

Les assignations conservent uniquement des références à la source, sur une occurrence précise. Leur état est relu à la source. Une désactivation conserve les liens mais interdit les nouvelles lectures/actions de la source. Retirer un lien ou supprimer un bloc ne supprime aucune tâche. La récurrence d’un bloc ne recopie jamais les assignations.

Les dates et heures calendaires portent un fuseau IANA ; une série à 9 h conserve son heure locale au changement d’heure. Les occurrences sont calculées sur une fenêtre bornée ; celles qui portent des exceptions ou assignations sont matérialisées avec une identité stable lors des déplacements. Les séries sans fin ne sont pas précréées en base.

L’action Planifier ouvre Agenda avec l’identifiant de tâche uniquement ; aucun titre ou brouillon dans l’URL. Le lien inverse est traité par Tâches. Les deux applications conservent leurs contrôles de navigation et leurs clients métier. Aucun stockage privé persistant dans le navigateur, service, ordonnanceur ou synchronisation externe supplémentaire. La réservation de temps ne donne pas de points ; l’achèvement d’une tâche garde ses règles existantes.

## Alternatives et conséquences

Des imports directs violeraient les frontières. Un assemblage uniquement dans le navigateur ne validerait pas atomiquement les références côté serveur. Utiliser les outils de l’assistant pour le lien métier couplerait un parcours manuel aux contrats d’exécution et de confirmation IA. Intégrer le calendrier dans Tâches ne répondrait pas à l’application autonome demandée.

La décision étend le contrat commun, ses tests et la documentation. Une migration additive globale introduit les tables Agenda dans la sauvegarde PostgreSQL existante ; aucun déplacement de tables ni réécriture de migration historique. Tester propriétaires, activation des deux applications, concurrence, récurrences, déplacements et statut vivant. Les capacités manuelles de l’assistant réutilisent les mêmes services et nécessitent une confirmation pour les écritures ; aucune planification automatique par IA.
