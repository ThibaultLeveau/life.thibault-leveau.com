# Sauvegardes, migrations et restauration

## Migration 0015 : assistant {#migration-0015-assistant}

`0015_assistant` ajoute sept tables `assistant_*` sans réécrire les données des applications. Le dump conserve réglages, ciphertexts des tokens, conversations, messages, résumés, sources de mémoire, exécutions, événements et reçus. Le trousseau `LIFE_ASSISTANT_ENCRYPTION_KEYS` reste hors du dump et de l’image : conserver une copie protégée indépendante, avec les références des sauvegardes et commits concernés. Les conversations et souvenirs ne bénéficient pas du chiffrement réservé aux tokens ; protéger les dumps comme les autres données privées.

Le suffixe de restauration marque les runs/messages `running` comme `interrupted`, invalide les propositions `preview` en `failed`, puis révoque toutes les sessions restaurées. Les succès `complete` restent intacts. Après restauration, aucune exécution ni proposition ancienne ne doit reprendre une écriture ; vérifier les reçus et formuler une nouvelle demande si nécessaire. Restaurer un ancien dump peut réintroduire des conversations, souvenirs ou credentials supprimés depuis : le signaler lors de l’intervention, appliquer les oublis nécessaires et remplacer les tokens concernés. Un oubli dans Life ne purge pas les sauvegardes historiques ni les copies déjà transmises au fournisseur.

Pour vérifier une copie restaurée, utiliser la clé historique correspondante, tester le déchiffrement sur un compte synthétique, comparer mémoire/messages/reçus, vérifier l’absence de runs actifs et la révocation des sessions. Une clé perdue ne se reconstruit pas depuis le dump : ressaisir un token dans les réglages. Cela n’empêche pas de récupérer les applications, conversations et souvenirs. Un simple test de format du dump ne prouve pas ces propriétés.

L’ancienne image ne connaît pas la révision `0015_assistant`. Le downgrade refuse si l’une des nouvelles tables contient des données, y compris des réglages ; ne pas les supprimer pour contourner ce contrôle. Privilégier une correction en avant ou une restauration explicite du dump et de l’image compatibles, avec leurs clés.

### Rotation du chiffrement

Générer une nouvelle clé Fernet dans un terminal privé. Mettre `nouvelle,ancienne` dans le trousseau protégé : la première chiffre, les autres permettent de déchiffrer. Conserver une sauvegarde indépendante du nouveau trousseau. Avec l’image publiée, contrôler puis rechiffrer le compte explicitement concerné :

```bash
export LIFE_IMAGE=$(cat .deployment/current-image)
docker compose --env-file .env.production run --rm --no-deps web \
  life rotate-assistant-key thibault --dry-run
docker compose --env-file .env.production run --rm --no-deps web \
  life rotate-assistant-key thibault
docker compose --env-file .env.production up -d --no-build --wait web
```

La commande verrouille ce compte, valide l’enveloppe utilisateur/fournisseur et rechiffre dans une transaction. L’aperçu ne modifie rien ; l’échec préserve le ciphertext. Elle n’affiche ni token ni clé et n’appelle aucun fournisseur. Vérifier le token avec la nouvelle clé seule sur une copie isolée avant de retirer l’ancienne du trousseau actif. Conserver les anciennes clés dans l’archive protégée tant que les dumps correspondants doivent être restaurables. Cette rotation ne remplace ni ne révoque le token chez le fournisseur.

## Sauvegarder

Depuis la racine du dépôt sur le serveur, avec `.env.production` configuré et PostgreSQL démarré :

```bash
./scripts/backup.sh
```

Le script utilise `pg_dump` au format custom PostgreSQL, sans propriétaires ni ACL. Le dump est cohérent même pendant les écritures. Il est écrit dans un fichier temporaire protégé, vérifié avec `pg_restore --list`, puis renommé dans `backups/life-<date UTC>-<pid>.dump`. Les permissions sont 700 sur le dossier et 600 sur le fichier. Une erreur ne publie pas de sauvegarde partielle.

Conserver avec la sauvegarde le SHA de l'image, la révision Alembic et la date. Les secrets de `.env.production` et l'image Docker ne font pas partie du dump. Le volume n'est pas une sauvegarde ; une copie sur le même VPS ne protège pas d'une perte du serveur. Copier régulièrement les dumps vers un stockage distinct, chiffré et accessible uniquement à l'opérateur.

Le déploiement crée une sauvegarde avant chaque migration, y compris un dump vide à la première activation. Aucun calendrier ni purge automatique n'est installé. Pour l'usage courant, prévoir des sauvegardes quotidiennes et avant toute opération de données ; choisir la rétention selon la perte de données acceptable, puis vérifier les restaurations régulièrement.

## Tester une restauration sans toucher à Life

Les commandes de `make test-container` créent une base isolée `life_restored` dans un PostgreSQL jetable. Elles génèrent le SQL du dump sans propriétaires/ACL, puis restaurent avec `psql --single-transaction --set ON_ERROR_STOP=1`, comme le script d'exploitation. Elles vérifient les préférences d’agenda, les événements, la suppression des objets absents du dump, la révocation des sessions, l'annulation complète en cas d'erreur, la migration et le trigger d'immuabilité. Elles n'utilisent aucune donnée réelle.

Pour une sauvegarde réelle, préparer un PostgreSQL **séparé**, sur la même version majeure, avec un rôle `life` propriétaire d'une base vide. Restaurer une copie de confiance et vérifier comptes, espaces, tâches, dates, événements et contraintes. Ne pas afficher leurs contenus dans des journaux publics. Un simple `pg_restore --list` confirme le format, pas la restauration complète.

## Restaurer la production

Cette opération remplace les données actuelles et rend Life indisponible. Identifier le dump, son commit et sa révision avant de commencer. Les changements postérieurs à la sauvegarde seront perdus dans la base restaurée ; le script sauvegarde d'abord l'état actuel pour permettre une récupération.

```bash
./scripts/restore.sh --confirm-data-replacement backups/life-DATE-PID.dump
```

Le script prend le même verrou que le déploiement, valide le format du dump, sauvegarde la base actuelle, arrête uniquement le service web Life puis remplace tout le schéma applicatif `public` dans une transaction. Les objets ajoutés après la sauvegarde sont également retirés ; le SQL temporaire est protégé puis supprimé. Il supprime les sessions restaurées pour éviter de réactiver un ancien cookie révoqué. En cas d'échec, le processus s'arrête et Life reste arrêté ; inspecter l'erreur avant toute reprise.

Après restauration :

1. Choisir l'image compatible avec la révision restaurée ; ne pas lancer une image au hasard.
2. Si un passage à une nouvelle révision est voulu, lire sa migration puis appliquer `life migrate` explicitement.
3. Redémarrer le service web, vérifier `/api/v1/health/ready` et le smoke test public.
4. Se reconnecter, comparer quelques données et leur historique, puis consigner l'incident.

Exemple avec une image connue compatible :

```bash
export LIFE_IMAGE=local/life:SHA_COMPLET_VERIFIE
docker compose --env-file .env.production up -d --no-build --wait web
./scripts/smoke-test.sh https://life.thibault-leveau.com
```

Ne jamais utiliser `docker compose down --volumes` pour une restauration. Ne pas supprimer le volume ou le dump de secours avant d'avoir validé la reprise.

## Migrations

```bash
uv run life migrate
# En production, avec LIFE_IMAGE défini :
docker compose --env-file .env.production run --rm --no-deps web life migrate
```

Alembic applique les migrations jusqu'à `head`. Elles font partie de l'image, restent explicites et ne sont pas exécutées par chaque worker. La migration initiale crée le schéma et les protections du journal ; elle ne crée aucun compte.

La migration initiale possède un `downgrade` pour les tests, qui **supprime toutes les tables métier**. Ce n'est pas une procédure de récupération de production. Pour une future évolution, tester le changement sur une copie et documenter sa compatibilité. Privilégier la correction en avant ou la restauration d'un dump connu.

La migration `0003_agenda` crée la table de préférences d’agenda, sans modifier les tâches, les événements ou les comptes existants. Elle est additive : l’ancienne application peut continuer à écrire ses tables pendant la migration, mais sa sonde de version ne reconnaît pas la nouvelle révision ; terminer le déploiement avec la nouvelle image. Sauvegarder avant migration, comme le fait `deploy.sh`.

Son aller/retour est testé avec tâches, échéances et résolutions existantes : le downgrade retire uniquement les préférences d’agenda, puis l’upgrade rétablit les valeurs par défaut. Ce downgrade perd les réglages et n’est pas un retour arrière automatique de production ; privilégier une correction en avant ou restaurer le dump compatible. Après restauration, vérifier aussi la période personnalisée et les options d’agenda, en plus des dates et événements.

Le retour à une image précédente ne restaure aucune donnée. `deploy.sh --rollback` vérifie que l'image reconnaît exactement la révision courante ; il s'arrête si elle ne la reconnaît pas. Un retour au socle antérieur à PostgreSQL nécessite une procédure spécifique à cette ancienne version ; les données doivent rester sauvegardées et le volume conservé.

## Migration 0002 : parents des espaces

`0002` ajoute seulement la relation nullable `parent_id`, son index et ses contraintes. Les données existantes deviennent des racines ; tâches, résolutions, événements et archives sont conservés. Sauvegarder avant migration comme le fait `deploy.sh`. Aucun nouveau secret, volume ou paramètre n'est requis.

Les écritures de l'ancienne image restent compatibles pendant l'ajout (elles ne renseignent pas le parent). La DDL peut brièvement verrouiller la table. Sa sonde de disponibilité détectera toutefois la différence de révision jusqu'au démarrage de la nouvelle image : ne pas considérer cela comme une migration sans interruption garantie. Après création d'une hiérarchie, ne pas réutiliser une ancienne image qui ignore ses règles d'archive ; le rollback automatique refuse la révision inconnue.

Le downgrade `0002 → 0001`, réservé aux tests ou à une intervention préparée hors service, conserve espaces et tâches mais **supprime tous les liens parent-enfant**. Le réupgrade les laisse à la racine. Préférer une correction en avant ; pour un retour complet, restaurer la sauvegarde avec l'image compatible selon la procédure ci-dessus.

Les dumps comprennent `parent_id` et les contraintes. Le test de restauration isolée compare les couples espace/parent avant et après restauration, en plus des événements et des sessions révoquées. Sur une copie réelle, vérifier également l'arbre, les enfants archivés, la navigation et les refus de cycles/rattachements inter-comptes, sans exposer les données dans les journaux.

## Migration 0004 : récurrences

`0004_recurrence` ajoute `tasks.recurrence` (JSONB nullable), `tasks.recurrence_completed` (entier, défaut 0), deux contraintes et les types d’événements `rescheduled`/`completion_undone`. Aucun texte, date ou événement existant n’est réécrit. La migration est additive pour l’ancienne image pendant la publication, mais sa sonde détecte la nouvelle révision ; terminer avec la nouvelle image avant d’utiliser les séries. La DDL prend brièvement des verrous. Aucune nouvelle variable de configuration ni service n’est nécessaire.

Sauvegarder avant migration via `deploy.sh`. Après publication, vérifier l’analyse, l’aperçu, la création puis la résolution d’une série sur des données de recette isolées. Les données antérieures doivent garder leurs dates, statuts et historiques.

L’aller/retour est possible tant qu’aucune récurrence ni nouveau type d’événement n’existe. Le downgrade refuse explicitement de perdre ces données après utilisation. Ne pas le contourner ni supprimer des événements : privilégier une correction en avant ou restaurer un dump antérieur avec l’image compatible selon la procédure de cette page. Le rollback d’image refuse la révision inconnue.

Les dumps contiennent les définitions complètes, ancres, fuseaux, exceptions, compteurs, dates courantes et tous les événements. Le test du conteneur compare les données de récurrence avant/après restauration, en plus de l’historique immuable et des préférences. Sur une copie de sauvegarde réelle, vérifier également la prochaine date calculée et une série finie ; ne pas lancer ces essais sur les données actives.

## Migration 0005 : applications

`0005_applications` ajoute `application_preferences` et ses contraintes, sans réécrire aucune donnée existante. Tâches est activée par défaut en l’absence de préférence ; les comptes existants conservent leur accès. Aucune variable, secret, base ou service supplémentaire n’est requis. La migration additive laisse l’ancienne application écrire ses tables pendant la publication ; sa sonde refuse toutefois la nouvelle révision. L’ancienne image ignore le garde d’activation : terminer avec la nouvelle image avant d’utiliser la bibliothèque.

`deploy.sh` sauvegarde avant migration. Vérifier le nouveau schéma, le catalogue, le refus 403 après désactivation puis les mêmes tâches et événements après réactivation sur un compte isolé. L’aller/retour sans préférence conserve les données existantes ; le downgrade refuse dès qu’une préférence existe, afin de ne pas perdre les choix. Ne pas supprimer ces lignes pour forcer un rollback en production : privilégier une correction en avant ou restaurer une sauvegarde connue avec l’image compatible.

Les tests de conteneur désactivent Tâches par l’API sur le compte synthétique avant le dump. Ils comparent propriétaire, identifiant, booléen et horodatage après restauration, y compris l’état désactivé ; les sessions restaurées restent révoquées. Les tests existants de tâches, récurrences, événements immuables, préférences et rollback transactionnel restent exécutés. Une sauvegarde antérieure à 0005 n’a pas d’activations personnelles ; après migration, les défauts s’appliquent.

## Migration 0006 Sport

La migration ajoute uniquement cinq tables `sport_*`, leurs contraintes et index. Les écritures de l’ancienne image sur Tâches restent compatibles pendant cette migration additive ; sa sonde exige néanmoins l’ancienne révision. Déployer la nouvelle image après migration. Aucun nouvel environnement, rôle, volume ou service n’est nécessaire.

Le dump PostgreSQL existant sauvegarde exercices personnels, programmes, sessions, séries, références de score, échéances de repos, réglages et mensurations, ainsi que les activations communes. Le catalogue fourni est embarqué dans l’image : conserver aussi l’image et son SHA. La restauration transactionnelle existante restaure tous les objets et révoque les sessions de connexion, sans abandonner les entraînements. Un repos écoulé s’affiche à zéro lors de la reprise.

Un downgrade vers `0005_applications` est possible seulement si **toutes** les tables Sport sont vides. Dès qu’une donnée Sport existe, il refuse la perte. Pour revenir à une image qui ne reconnaît pas `0006_sport`, préférer une correction en avant ou restaurer explicitement un dump compatible selon la procédure de ce guide. Les migrations déjà publiées ne sont pas réécrites. Les tests conteneur comparent le contenu des cinq tables avant/après restauration sur une base synthétique isolée.

### Propositions de séries Sport

Le préremplissage ajoute `suggested_values` aux nouvelles entrées JSONB de `sport_sessions`, sans changer la révision `0006_sport`. Le dump et la restauration existants conservent ces propositions avec les cibles, séries et dates ; les tests conteneur comparent leur contenu. Les anciens instantanés sans cette clé restent lisibles par la nouvelle version.

**Compatibilité de retour arrière :** les versions antérieures à cette livraison refusent cette clé supplémentaire dans leurs contrats d’entraînement. Après création d’un nouvel entraînement, ne pas utiliser simplement `deploy.sh --rollback` vers une telle image : sa sonde Alembic ne détecte pas cette incompatibilité JSON. Privilégier une correction en avant conservant le nouveau contrat. Une restauration explicite de la sauvegarde antérieure, puis de son image compatible, reste possible selon la procédure ci-dessus et perd les écritures postérieures au dump ; ne pas retirer les clés ni réécrire l’historique directement en production.

## Migration 0007 HYROX

Sauvegarder avec la procédure habituelle avant `0007_hyrox`. Cette migration ajoute deux colonnes `competition_date DATE NULL` dans les programmes et séances Sport, sans modifier les autres champs. Les données existantes restent identiques et sans date. Le code précédent peut continuer ses écritures pendant l’ajout, mais sa sonde exige sa révision Alembic exacte : un simple retour d’image est refusé après migration.

La restauration transactionnelle habituelle conserve ces colonnes et l’intégralité des tables Sport. La recette conteneur compare leurs valeurs, y compris des dates différentes entre un programme et sa séance. Les tests de migration vérifient l’aller-retour sans date et la préservation des lignes existantes. Une rétrogradation vers `0006_sport` refuse toute date présente, même uniquement dans une séance historique. Préférer une correction en avant ; une restauration de sauvegarde antérieure exige l’arrêt des écritures et la prise en compte des données créées depuis, selon la procédure complète ci-dessus. Ne jamais effacer des dates de production pour contourner ce refus.

## Migration 0008 langue du compte

`0008_locale`, après `0007_hyrox`, ajoute `users.locale`, non nul, défaut `fr`, contrainte `fr/en`. Les comptes existants restent en français. Aucun historique ni instantané métier n’est réécrit. Sauvegarder avant migration et terminer avec la nouvelle image : l’ancienne sonde ne reconnaît pas cette révision.

Le downgrade vers `0007_hyrox` refuse dès qu’un compte a choisi `en`. Ne pas modifier les préférences pour forcer un retour en production : privilégier une correction en avant ou restaurer explicitement un dump connu avec l’image compatible. L’aller/retour sans préférence anglaise et le refus de perte sont testés.

Le dump contient la langue comme le thème. Les traductions des 680 exercices et les messages sont embarqués : conserver l’image et son SHA avec la sauvegarde. La recette conteneur enregistre `en` via l’API avant le dump et compare les préférences restaurées, en plus des cinq tables Sport, des récurrences et de l’historique immuable. Vérifier après restauration la reconnexion, les deux langues, un exercice fourni et un exercice personnel homonyme sur un compte de recette.

<a id="migration-0009-suivi"></a>

## Migration 0009 Habitudes

`0009_tracking` ajoute les cinq tables `tracking_trackers`, `tracking_definitions`, `tracking_entries`, `tracking_entry_revisions`, `tracking_settings` et la protection SQL des historiques. Aucun compte, événement Tâches, entraînement ou préférence existante n’est transformé. L’ancienne image peut écrire ses propres tables pendant cette migration additive ; sa sonde ne reconnaît pas la nouvelle révision. Terminer la publication avec la nouvelle image. Aucun secret, service ou volume supplémentaire.

Le dump complet contient définitions datées, valeurs, instantanés de sources, corrections, archives, ordre et fuseaux. Le test de restauration du conteneur compare intégralement les cinq tables avant/après restauration dans une base jetable, ainsi que les autres applications et la révocation des sessions. Après restauration, vérifier une saisie manuelle/automatique, son historique, le calendrier et les XP. Une source inactive doit conserver sa valeur enregistrée sans autoriser de nouveau calcul.

Le downgrade vers `0008_locale` refuse dès qu’une table Habitudes contient des données, y compris les réglages. Ne pas supprimer de données ou contourner les triggers pour forcer le retour. Préférer une correction en avant ; sinon restaurer un dump connu et une image compatible selon la procédure complète de cette page. Un simple rollback d’image ne restaure pas les données et refuse une révision inconnue.

## Fin de séance Sport incomplète

La fin partielle enrichit les séries JSONB de `sport_sessions` avec `skipped: true` et des mesures à zéro pour les séries non effectuées, sans nouvelle migration SQL (révision `0008_locale`). Les séries existantes restent intactes et se lisent avec `skipped: false` par défaut. Le dump et la restauration transactionnelle habituels conservent ces marqueurs, résultats, dates et scores ; la recette conteneur crée des séances partielles et compare toutes les tables Sport après restauration.

Les images antérieures refusent les zéros et le champ `skipped` dans leurs contrats de résultat. Après une première fin partielle, **ne pas revenir directement à une ancienne image**, même si sa sonde Alembic reconnaît la même révision. Préférer une correction en avant. Si une restauration antérieure est nécessaire, suivre la procédure complète avec arrêt des écritures, dump compatible et son image, en tenant compte des données postérieures au dump ; ne pas supprimer les marqueurs ni réécrire les résultats en production.

## Migration 0010 : progression

`0010_progression` ajoute activités, récompenses, préférences et marqueurs de reprise dans PostgreSQL. Le dump habituel inclut ces quatre tables et les triggers d’immuabilité ; aucun volume ou service supplémentaire. Les tests conteneur comparent tous leurs champs après restauration et vérifient que le journal restauré refuse une modification.

La migration ne réécrit aucune donnée des applications. La commande explicite `life backfill-progression <compte> --dry-run` permet d’estimer les activités et XP de base à reprendre ; retirer `--dry-run` réalise la reprise pour ce seul compte, dans une transaction avec verrou propriétaire. Les bonus de quêtes sont évalués pendant l’import. Une exécution répétée ne duplique pas les gains. Ne pas boucler automatiquement sur les comptes : le déploiement n’effectue aucune reprise globale.

L’ancienne image ne connaît pas la révision `0010_progression` ; le rollback automatique de déploiement refuse ce schéma. Le downgrade refuse toute donnée de progression, y compris les préférences, afin d’éviter leur perte. Préférer une correction en avant ; si une restauration est nécessaire, restaurer un dump complet compatible puis l’image correspondante. Ne jamais supprimer les récompenses ni désactiver les triggers pour faire passer un retour arrière.

## Migration 0011 OKR

`0011_okr` est additive : objectifs, événements et réglages, sans réécriture de Tâches/Sport/Habitudes. L’ancienne image peut continuer à écrire ses propres tables pendant la migration, mais sa sonde refuse la révision inconnue ; publier ensuite la nouvelle image. La rétrogradation refuse toute donnée OKR, y compris un réglage de fuseau, pour ne pas détruire les réalisations. Elle ne sert qu’à un aller/retour sur des tables vides ; une restauration compatible reste nécessaire pour un vrai retour arrière.

Sauvegarder toute la base avant migration. Restaurer ensemble `okr_objectives`, `okr_events`, `okr_settings`, les utilisateurs/activations et les tables de progression selon la procédure transactionnelle commune. Vérifier parents, identifiants de résultats, valeurs/cibles, versions, dates, archives, instantanés par trimestre et XP dédupliqués. Les événements restaurés doivent refuser UPDATE/DELETE. Les tests conteneur comparent chaque champ des trois tables source/restauration, conservent les quêtes et vérifient ce trigger. Les sessions sont invalidées selon la procédure habituelle.

## Calendriers de progression par application

Les jours choisis sont enregistrés dans `progression_settings.settings.usage_days`, avec les mêmes versions et contrôles de propriétaire. La révision SQL reste `0011_okr` ; aucun nouveau service ou fichier de données. Les documents historiques sans cette clé sont lus avec leur comportement antérieur. Les sauvegardes PostgreSQL incluent les calendriers, vacances et versions ; les tests conteneur comparent ces documents après restauration, avec un suivi limité au dimanche et Sport trois jours par semaine.

La compatibilité des images ne se déduit pas de la seule révision Alembic : une image antérieure à cette fonctionnalité refuse la clé JSON `usage_days`. Après enregistrement de réglages par la nouvelle image, **ne pas utiliser le rollback automatique vers une ancienne image**. Préférer une correction en avant. Si une restauration est indispensable, restaurer une sauvegarde complète compatible avec l’image choisie selon la procédure commune, en tenant compte des activités postérieures au dump. Ne pas supprimer manuellement les préférences ni réécrire les journaux pour forcer un retour.

## Migration 0012 — Recettes et courses

Sauvegarder avant publication. `0012_recipes` ajoute six tables et le catalogue initial de 301 ingrédients, sans modifier les anciennes données ni les droits/services. L’ancien processus peut continuer ses écritures dans ses tables pendant la migration additive ; son contrôle de révision ne reconnaît toutefois pas le nouveau schéma. Une ancienne image n’est donc pas un retour arrière compatible : privilégier la correction en avant, sinon restaurer le dump antérieur et son image correspondante après arrêt des écritures.

Le downgrade est autorisé uniquement sans recettes, lignes, listes, événements ni ingrédients personnels ; le catalogue fourni seul peut être retiré. La sauvegarde PostgreSQL complète inclut ingrédients personnels/fournis, décimaux, acheté, archives, fins, instantanés et progression. Le test conteneur compare chaque champ des six tables après restauration, puis contrôle l’immuabilité des événements et la révision. Les sessions sont invalidées par la procédure existante. Une désactivation conserve ces données et ne remplace jamais une sauvegarde.

## Migration 0013 — unités des recettes

`0013_recipe_units` élargit les unités des ingrédients et lignes de recettes/listes à `g/mg/l/ml/tsp/tbsp/u`, sans convertir ni réécrire les quantités, achats, dates ou historiques. Sauvegarder avant migration et restaurer les six tables Recettes ensemble avec le reste de la base selon la procédure transactionnelle ci-dessus. Le test de restauration compare tous leurs champs, y compris les nouvelles unités et les instantanés.

Les anciennes écritures g/l/u restent compatibles pendant la migration, mais la sonde de l’ancienne image refuse la nouvelle révision Alembic. Après utilisation d’une nouvelle unité, l’ancienne application ne peut plus lire tous les objets. Ne pas relancer une ancienne image sur cette base : préférer une correction en avant ou restaurer une sauvegarde compatible avec son image. Le downgrade vers `0012_recipes` refuse toute nouvelle unité présente dans un ingrédient, une ligne ou l’historique immuable, même après retrait de la ligne. Sans nouvelle unité, il réduit les colonnes et contraintes sans perte.

## Filtres d’agenda et actions groupées Tâches

La livraison UX de Tâches conserve la révision `0013_recipe_units` et les tables existantes. Les filtres `search`, `workspace_id`, `priority`, `label_id` étendent le JSON des préférences d’agenda ; les anciennes préférences reçoivent les défauts à la lecture. Le dump/restauration PostgreSQL habituel conserve filtres, tâches, récurrences et événements. Une ancienne image ne reconnaît pas ces quatre clés (validation stricte) : avant un retour à une version antérieure, sauvegarder puis retirer uniquement ces clés des préférences d’agenda concernées, ou restaurer la sauvegarde préalable avec son image. Ne pas déduire la compatibilité du seul numéro Alembic. Les actions groupées n’introduisent pas de nouveau type de donnée ni d’effacement d’historique.

## Migration 0014 — finition Sport

Sauvegarder avant `0014_sport_ux`. Elle ajoute les préférences de vue/version et les instantanés de préparation sans réécrire les résultats existants. Le dump complet conserve les cinq tables Sport et le journal commun de progression ; la recette de restauration compare tous leurs champs, y compris les nouvelles colonnes. Aucun service, volume ou secret supplémentaire.

Le downgrade vers `0013_recipe_units` refuse toute préférence de vue enregistrée, tout contexte explicite ou toute note de préparation figée non vide. Sans ces données nouvelles, il retire les colonnes sans toucher aux séries, dates, scores ou au repos. La nouvelle révision rend la sonde de l’ancienne image incompatible : préférer une correction en avant ; sinon restaurer une sauvegarde compatible avec son image en suivant la procédure transactionnelle de ce guide. Ne pas supprimer des préférences ou des notes pour contourner le refus de perte. Une restauration révoque les sessions de connexion, conserve les séances métier et leurs échéances, puis se vérifie par relecture API après connexion.

## Score Sport v2

La révision SQL reste `0013_recipe_units`. Le calcul ajoute `scoring` dans les métriques JSONB existantes, sans modifier les mesures brutes. Le dump PostgreSQL et la restauration transactionnelle conservent références, provenance, compteurs, scores et racines ; la recette conteneur compare intégralement les tables Sport après création de séances v2 partielles et vides. Les anciens scores numériques v1 sont conservés.

Sauvegarder avant la publication et la réparation ciblée des scores manquants. La reprise API ne modifie ni séries, dates, notes, versions ni récompenses et une répétition n’a aucun effet. Revenir à l’image précédente est **incompatible** malgré le même schéma SQL : elle refuse les champs JSON inconnus et pourrait prendre une séance v2 vide comme diviseur de référence. Préférer une correction en avant ; une restauration exige un dump et une image compatibles, l’arrêt des écritures et la prise en compte des données intervenues depuis la sauvegarde. Ne pas supprimer les détails du calcul pour contourner cette limite.

## Migration 0016 : sources et dictée

La migration additive `0016_assistant_sources` ajoute `assistant_sources`, `assistant_transcription_settings` et le marqueur `external_context` (faux pour l’historique existant). Les dumps PostgreSQL incluent fichiers binaires, extraits et credentials chiffrés : prévoir la croissance bornée par quota. Aucun volume de fichiers séparé ni sauvegarde audio ; le trousseau doit toujours être conservé séparément. Les suppressions locales n’effacent pas une ancienne sauvegarde.

Le downgrade refuse toute source (même retirée), configuration de dictée ou conversation marquée externe afin de préserver données et confirmations. Une image ancienne ne reconnaît pas la nouvelle révision. Ne pas revenir en arrière en supprimant les tables : restaurer ensemble une sauvegarde et son image compatibles selon la procédure existante.

Après restauration, `restore-suffix.sql` révoque les sessions, interrompt les tours, invalide les aperçus, libère les baux de transcription et supprime les réservations d’import inachevées. Sources prêtes/attachées, empreintes, métadonnées, extraits, marqueur externe et credentials restent inchangés. Vérifier leur intégrité et téléchargement authentifié sur compte synthétique. `life rotate-assistant-key <compte> --dry-run`, puis sans cette option, valide/rechiffre les deux credentials dans une transaction ; une clé illisible annule l’ensemble. Conserver les anciennes clés nécessaires aux dumps antérieurs.


## Migration 0017 — articles libres {#migration-0017-articles-libres}

`0017_shopping_free_items` étend uniquement les lignes de courses existantes : référence d’ingrédient facultative, nom libre et clé normalisée. La sauvegarde PostgreSQL habituelle conserve ces champs avec les achats, listes/modèles, événements et progression. Restaurer les six tables Recettes avec le reste de la base selon la procédure transactionnelle ; le test conteneur exige des articles libres et compare tous les champs après restauration.

Les anciennes écritures catalogue restent compatibles pendant la migration additive. Aucun nom, identifiant, achat ou instantané historique n’est réécrit. L’ancienne image ne reconnaît ni la révision ni les lignes libres : ne pas la relancer sur la base migrée. Préférer une correction en avant ; sinon arrêter les écritures et restaurer ensemble le dump antérieur et son image. Le downgrade refuse tout article libre courant **ou présent dans l’historique**, même après retrait de la ligne. Sans article libre ni trace historique, l’aller-retour conserve les données catalogue. Aucun nouveau secret, volume ou service.

## Imports web de recettes

La migration 0018 ajoute `source_url`, `source_title`, `imported_at` aux recettes et `recipes_web_import_receipts` (clé composée propriétaire/import, lien composé recette/propriétaire, empreinte du contenu, date). Les sauvegardes PostgreSQL conservent provenance, reçus et événements de création ; désactiver/réactiver Recettes ne les modifie pas. Rejouer un import restauré retrouve la recette existante. Une rétrogradation avec des reçus refuse de perdre ces données.

Les pages, captures, cookies et profils du navigateur sont temporaires et exclus des sauvegardes ; arrêter `recipe-browser` avant une restauration puis le relancer pour invalider aussi les baux en mémoire. Protéger séparément `.env.production` et son token de service. Le navigateur n’a aucun volume persistant, accès SQL ou token IA.

## Migration 0019 — Sections de préparation

Sauvegarder avant `0019_recipe_sections`. L’ajout de `recipes_recipes.sections` avec défaut `[]` ne réécrit ni préparation ni événements. Les écritures anciennes peuvent continuer pendant cette migration additive ; les nouvelles sections nécessitent la nouvelle image. Ne pas reprendre une ancienne image pour éditer des sections qu’elle ne sait pas afficher. Le downgrade refuse toute recette contenant des sections, afin de ne pas perdre de texte. Aucune rétrogradation ni suppression automatique.

Le dump habituel comprend sections ordonnées, historique et reçus d’import. La recette de restauration compare les tables Recettes source/restaurées et vérifie la présence de sections non vides. Sur une base jetable, vérifier textes, titres, ordre, nouvelles modifications, archives et désactivation/réactivation après restauration. Les événements anciens restent sans sections ; ceux créés après migration conservent le tableau complet.

## Migration 0020 : activation Life AI

Sauvegarder avant migration avec la procédure habituelle. Le dump inclut `application_preferences` et toutes les tables `assistant_*` ; conserver aussi le trousseau chiffrant les credentials. L’upgrade est additif et ne déplace aucune donnée. Restaurer avec une image connaissant `0020_life_ai` : comparer activation, dates, conversations/messages, sources, souvenirs et paramètres, puis vérifier que les applications désactivées restent inaccessibles. Le rétablissement invalide toujours sessions, tours et confirmations en attente selon la procédure existante.

Une ancienne image expose le chat sans contrôle Life AI. Le downgrade refuse toute préférence Life AI explicitement désactivée et conserve les préférences activées pour un nouvel upgrade. Il ne constitue pas une autorisation d’exposer des comptes créés après la migration et désactivés par défaut : ne pas revenir à une ancienne image avec ces comptes. Préférer une correction compatible ou une restauration coordonnée d’une sauvegarde antérieure ; aucune rétrogradation automatique.

## Patrimoine

La migration additive `0021_wealth` ajoute quatre tables et le trigger d’immutabilité des relevés, sans modifier les anciennes tables. Le dump PostgreSQL existant inclut automatiquement types, comptes/dettes retirés, échéanciers, versions, reçus et corrections. Conserver l’image et sa sauvegarde avant migration. Tester une restauration sur une base isolée : comparer intégralement les quatre tables, consulter les anciens relevés, vérifier le refus de réécriture et désactiver/réactiver sans perte. Le downgrade refuse toute donnée Patrimoine, même un simple réglage de types. Une ancienne image n’annule pas cette migration et peut refuser sa révision ; ne pas la redémarrer après publication sans restauration explicite et coordonnée d’une sauvegarde compatible. Les écritures des anciennes applications restent compatibles pendant la migration additive.

## Cartes Tâches dans Life AI

Les cartes Tâches réutilisent les données métier existantes. Le dump existant conserve tâches, événements, conversations et reçus. Les métadonnées et filtres supplémentaires sont des champs de réponse et, éventuellement, du JSON de reçu ; une ancienne image peut ignorer ces champs. Après restauration, les cartes relisent les versions et activations restaurées. Les brouillons, sélections et expansions ne sont pas restaurés. Ne rejouer aucune écriture depuis un reçu.

## Migration 0022 : associations des réponses Life AI

La colonne nullable `assistant_messages.answer_blocks` conserve les passages de réponse et les identifiants de leurs reçus. Les anciens contenus et snippets restent inchangés, avec `NULL` pour les associations historiques inconnues. Le serveur vérifie propriétaire/exécution, application, unicité et bornes avant publication. Le dump PostgreSQL existant inclut cette colonne ; une restauration doit conserver exactement contenu, blocs et snippets. Le downgrade refuse toute association enregistrée. Les anciennes écritures restent compatibles pendant la migration additive, mais ne produisent pas de blocs ; une ancienne image peut refuser la nouvelle révision. Restaurer une sauvegarde compatible si un retour complet est nécessaire. Aucun nouvel accès ni secret.

## Intégrations Patrimoine

La révision reste `0021_wealth`. Le dump existant inclut relevés Patrimoine, lignes/préférences/état de reprise de progression et instantanés Habitudes. Restaurer et comparer cet ensemble ; répéter la reprise explicite seulement sur un compte isolé nommé pour vérifier la déduplication. Une ancienne image sans ces fournisseurs conserve les lignes mais n’enregistre pas les nouveaux gains Patrimoine et n’évalue pas ses métriques ; republier l’image courante avant de reprendre ces parcours.

## Migration 0023 — Archives des courses

Créer le dump habituel avant migration. Dates de fin historiques, achats, événements et XP doivent être identiques après restauration ; les anciennes listes terminées gagnent seulement un événement d’archive et une version. Le downgrade retire la contrainte mais conserve archives et événements, sans remettre les listes terminées parmi les actives. Une ancienne image peut refuser la révision et n’applique pas le nouveau cycle de vie : utiliser une image compatible ou restaurer intégralement une sauvegarde après accord explicite. Arrêter l’ancien processus web pendant la migration puis démarrer l’image validée ; une ancienne écriture de fin violerait la nouvelle contrainte. Aucun secret, service ou stockage ajouté.


## Notes

Les tableaux Kanban sont inclus dans le JSON et les versions de la sauvegarde existante, sans migration SQL. La recette de restauration conserve un tableau synthétique et vérifie exactement colonnes, ordre, identifiants et texte multiligne après réactivation/restauration de page. Après enregistrement d'un bloc `kanban`, ne pas republier une image Notes antérieure à sa prise en charge : elle peut refuser le document ou retirer le bloc dans son éditeur. Utiliser une image compatible ; un retour des données exige une restauration explicitement coordonnée. L'export JSON conserve le tableau, tandis que le Markdown n'en conserve que les titres et textes.

Le dump PostgreSQL standard contient les cinq tables `notes_*`, les documents JSON, images binaires et toutes les versions. Aucun fichier externe, volume supplémentaire ou secret spécifique. Sauvegarder avant `0024_notes`. L’ancienne image reste compatible avec les tables additives, mais ne propose pas Notes. Le downgrade refuse toute page, préférence ou image Notes existante pour empêcher une perte silencieuse.

Restaurer sur une base jetable, démarrer une image compatible puis vérifier : arborescence et ordre, texte et formatage, tags/favoris/modèles, images privées et backlinks, versions et restauration, archives héritées, paramètres et désactivation/réactivation. Comparer les UUID, dates, versions et octets avant/après. Le test conteneur conserve une page et une image synthétiques dans le dump et les relit après restauration. Les exports Markdown/JSON d’une page ne remplacent pas cette sauvegarde complète. Surveiller la croissance des versions immuables et la limite d’images de 100 Mo par compte.

## Coffre documentaire

Les six tables `vault_*`, octets originaux et texte extrait inclus, sont dans le dump PostgreSQL existant : aucun volume de fichiers séparé. Sauvegarder avant `0025_vault`, restaurer le dump entier avec les scripts existants et comparer métadonnées, versions, SHA-256 et empreinte des octets restaurés. Vérifier un téléchargement, un document en corbeille et l’état désactivé sur une base jetable. Les quotas (512 Mio par compte, versions/corbeille comprises) bornent la croissance, sans remplacer le suivi de l’espace et de la rétention. Les sauvegardes contiennent des documents privés : conserver les permissions et la rétention d’exploitation. Une suppression de la base active ne supprime pas les anciennes sauvegardes. Le downgrade refuse de perdre dossiers, documents, préférences ou réservations ; restaurer une sauvegarde compatible si nécessaire. L’ancienne image ignore ces tables mais sa sonde refuse la nouvelle révision.

## Agenda

Le dump PostgreSQL complet inclut `agenda_entries`, `agenda_occurrences` et `agenda_assignments`, ainsi que les tâches et les préférences d’activation. Ne pas restaurer uniquement les liens sans leurs données sources. Appliquer `life migrate` après restauration ; vérifier la révision `0026_agenda`, réactiver Agenda/Tâches si nécessaire et relire une série avec occurrence déplacée, assignations et statut de tâche. Le test conteneur conserve une série et son occurrence personnalisée à travers le dump/restauration, y compris quand Agenda est désactivé. Les UUID et dates restent identiques. Aucun fichier annexe ni secret spécifique Agenda. Le downgrade refuse de supprimer les données existantes ; un retour applicatif utilise la procédure générale et une sauvegarde vérifiée.
