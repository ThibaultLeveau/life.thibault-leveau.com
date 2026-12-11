# LifeOS

LifeOS réunit un **Dashboard** sur `/`, une rangée compacte d’applications activées (Life AI en premier), un sélecteur avec recherche instantanée et une carte pour démarrer une conversation. **Life AI** est une application autonome sur `/ai` : chat, historique, mémoire, sources et dictée. Le message saisi sur le Dashboard rejoint Life AI et est envoyé une fois lorsque le fournisseur est configuré ; sinon il reste en brouillon. [Guide Life AI](docs/assistant.md) · [API](docs/assistant-api.md) · [ADR 011](docs/decisions/011-dashboard-life-ai.md).

Dans Life AI, les cartes Tâches permettent de résoudre, modifier, déplacer, dupliquer et archiver/restaurer les tâches, ainsi que de gérer espaces et sections. Les petites listes restent compactes, sans pagination inutile ; l’agrandissement apparaît seulement lorsque le contenu dépasse la hauteur maximale. Chaque passage de réponse désigne explicitement ses cartes ; les autres lectures restent dans Consultations. Leur état est actualisé, avec un signalement si les tâches ont changé depuis la réponse. [Guide interactif FR/EN](docs/assistant.md#gerer-taches-dans-life-ai).

Activez les applications qui vous sont utiles dans la bibliothèque, avec une connexion et un thème communs. La désactivation conserve les données et se révoque à tout moment. [Guide de la bibliothèque](docs/applications.md).

Un espace personnel pour organiser ses tâches : espaces et sous-espaces, sections, listes à cocher et kanban en glisser-déposer, avec thèmes clair et sombre. Une vue **À venir** réunit les échéances de tous les espaces, avec périodes configurables et dates en langage humain. Les sections forment les listes et les **lignes** du tableau ; les statuts deviennent ses colonnes.

Les titres reconnaissent les dates et récurrences françaises ou anglaises, selon la langue du compte, pendant la saisie : « Lire demain », « Courir tous les lundis ». Le planificateur propose un calendrier, des récurrences personnalisées avec aperçu, des exceptions et une fin de série. Chaque résolution conserve son historique et prépare la prochaine occurrence.

Les raccourcis se composent : « tous les mercredis toutes les trois semaines », « les 1er et 21 de chaque mois » ou « un jour sur deux pour cinq fois sauf demain ». Les nombres peuvent s’écrire en lettres. L’aperçu affiche les prochaines dates ; une composition incomplète ou contradictoire est expliquée avant l’enregistrement.

**[Ouvrir Life](https://life.thibault-leveau.com/)** · **[Documentation](https://life.thibault-leveau.com/documentation/)** · **[Référence API](https://life.thibault-leveau.com/api/docs)**

## Documentations séparées

L’[annuaire FR](https://life.thibault-leveau.com/documentation/) et l’[annuaire EN](https://life.thibault-leveau.com/documentation/en/) donnent accès à douze guides indépendants : **Technique**, **Général**, **Life AI**, **Tâches**, **Sport**, **Habitudes**, **Objectifs OKR**, **Cuisine**, **Patrimoine**, **Notes**, **Documents** et **Agenda**. Chaque guide possède sa navigation et sa recherche, avec un lien vers la même page dans l’autre langue. Les guides utilisateur expliquent les fonctionnalités et présentent des captures réelles FR/EN sur des comptes fictifs. Les anciens liens restent valides.

Les sources françaises restent dans `docs/`, leurs traductions dans `docs/en/`. `mkdocs.yml` déclare les guides ; `scripts/documentation.py` limite navigation et recherche à chacun, dans la même compilation et image existantes. `make docs-screenshots` régénère les captures sur une base jetable ; voir [Tests](docs/tests.md#documentation-et-captures). Toute nouvelle page doit être classée et traduite.

## Architecture

FastAPI / Python 3.13 sert React / TypeScript, l'API et MkDocs depuis une image Docker commune. PostgreSQL 17 conserve les données privées et l'historique des résolutions. SQLAlchemy et Alembic gèrent les transactions et les migrations. Le compte personnel utilise un mot de passe Argon2 et une session sécurisée. Le service web rejoint le Caddy existant ; PostgreSQL reste sur un réseau privé.

| Dossier | Responsabilité |
| --- | --- |
| `backend/src/life_app/core/` | Configuration, connexions et journaux |
| `backend/src/life_app/apps/<id>/` | Manifeste, routes, modèles, contrats et services de chaque application |
| `backend/src/life_app/platform/` | Connexion, bibliothèque, progression et moteur IA partagé |
| `backend/src/life_app/api/` | API versionnée et sondes |
| `backend/src/life_app/migrations/` | Migrations versionnées incluses dans l'image |
| `frontend/src/apps/<id>/` | Manifeste, page, types, API, composants et styles de chaque application |
| `frontend/src/platform/`, `frontend/src/shared/` | Session, API/CSRF, bibliothèque, composants et styles communs |
| `frontend/src/app/`, `frontend/src/pages/` | Shell, accueil et bibliothèque |
| `backend/tests/`, `frontend/tests/` | Tests HTTP/PostgreSQL et parcours navigateur |
| `docs/` | Guides utilisateur, architecture, API et exploitation |
| `infrastructure/`, `scripts/` | Intégration Caddy/PostgreSQL, publication et sauvegardes |

**Documents** (`/vault`) propose un explorateur de dossiers avec fil d’Ariane, création contextuelle, déplacements par glisser-déposer ou navigateur de destination, clic droit et appui long mobile. Sa vue liste compacte propose une sélection par rectangle, des actions individuelles et des déplacements groupés de dossiers/documents. Il conserve vos originaux, dossiers, tags, favoris et versions avec recherche, aperçu, téléchargement et corbeille récupérable. [Guide FR/EN](docs/vault.md) · [API](docs/vault-api.md).

Voir [l'architecture](docs/architecture.md), l'[ADR des applications](docs/decisions/003-applications-lifeos.md) et le [guide utilisateur](docs/taches.md).

## Démarrage

Prérequis : Git, uv, Python 3.13, Node.js 24/npm et Docker avec Compose v2 (ou un PostgreSQL 17 local configuré).

```bash
make install
cp .env.example .env
make dev-db
make migrate
uv run life create-user thibault
```

La commande demande un mot de passe de 12 caractères minimum. Aucun compte prédéfini n'est livré. Dans trois terminaux :

```bash
make dev-backend   # http://127.0.0.1:8100/api/docs
make dev-frontend  # http://localhost:5173/tasks
make dev-docs      # http://127.0.0.1:8101/documentation/
```

Utiliser l'origine `http://localhost:5173` configurée dans `.env` pour les contrôles CSRF. Vite transmet `/api` au backend et `/documentation` à MkDocs. Les identifiants PostgreSQL de l'exemple servent uniquement au développement.

## Vérifier

```bash
make check        # Ruff, format Python, TypeScript et syntaxe shell
make test         # tests Python/HTTP sur PostgreSQL isolé
make build        # frontend et documentation en mode strict
make docker-build
(cd frontend && npx playwright install --with-deps chromium)
make test-container # image, navigateur et restauration d'une sauvegarde isolée
```

`make test` démarre puis supprime son PostgreSQL de test. Un serveur existant peut être fourni via `LIFE_TEST_DATABASE_URL` : les tests y créent et suppriment uniquement leur schéma aléatoire. Les dépendances sont verrouillées dans `uv.lock` et `frontend/package-lock.json`. La CI exécute ces validations sans déploiement automatique.

## Exploitation

La première activation nécessite les secrets PostgreSQL, la migration et la création du compte. Suivre le [déploiement](docs/deploiement.md), puis les [sauvegardes et restaurations](docs/sauvegardes.md). Après chaque changement fusionné, y compris documentaire, l'agent déploie le dernier `main` validé sur le VPS et vérifie la publication. La fusion GitHub ne publie pas elle-même le site.

Toutes les opérations de l'interface sont accessibles par [API](docs/api.md). L’application **Sport** propose 680 exercices, programmes, entraînements avec repos, mensurations et statistiques. Les programmes HYROX bénéficient d’un habillage monochrome et d’un compte à rebours de compétition. [Guide Sport](docs/sport.md). Les statistiques de tâches restent à développer. [Objectifs OKR](docs/okr.md) propose quatre horizons, un arbre des objectifs adapté au mobile, résultats clés, kanban trimestriel et réalisations historiques, avec métriques Habitudes et 60 quêtes. Les tâches, sections et espaces sont archivables, sans suppression définitive dans cette version.

Les trois points et le clic droit ouvrent les actions de tâche : modifier, dupliquer et supprimer (avec restauration dans les archives). Sélectionner plusieurs tâches par rectangle souris ou appui long mobile permet de les replanifier, déplacer ou supprimer ensemble. La navigation et les commandes s’adaptent aux petits écrans ; voir le [guide des tâches](docs/taches.md#selectionner-plusieurs-taches).

LifeOS, Tâches, Sport, Habitudes et Objectifs OKR sont disponibles en **français et en anglais**, avec un choix de langue conservé par compte. Les 680 exercices par défaut sont traduits ; les contenus personnels restent intacts. Voir [Langues et traductions](docs/internationalisation.md) et l’[ADR 004](docs/decisions/004-internationalisation.md).

<a id="suivi-personnel"></a>

## Habitudes

[Habitudes](docs/tracking.md) est disponible dans la bibliothèque : habitudes quotidiennes, hebdomadaires, mensuelles et annuelles, données manuelles ou issues de Tâches/Sport, calendrier mois/année, saisie guidée, statistiques et récompenses. Le cadre sidebar/topbar est partagé avec Sport. Les [intégrations](docs/integrations.md) utilisent un contrat de fournisseurs approuvé dans l’[ADR 005](docs/decisions/005-integrations-tracking.md).

Les [réussites](docs/progression.md) proposent **60 quêtes par application**, une progression jusqu’au niveau 100, dix titres, des séries avec jours d’utilisation choisis par application et vacances et un journal des gains. Le badge commun affiche niveau, titre, série et quêtes proches dans Tâches, Sport et Habitudes.

## Recettes et courses

Terminer les courses archive automatiquement la liste, avec achats et historique conservés. L’interface propose préparation/magasin, ajout dépliable, actions regroupées et réouverture depuis les archives sur mobile et ordinateur.

[Cuisine](docs/recipes.md) propose un catalogue de **301 ingrédients FR/EN**, vos ingrédients privés, des recettes à portions ajustables, le cumul des ingrédients, des listes et modèles réutilisables et un mode magasin mobile/ordinateur. Ses quatre métriques et **60 quêtes** sont disponibles dans Habitudes. Toutes les opérations disposent de leur [API](docs/recipes-api.md). L’application est désactivée par défaut.

Les [réglages généraux](docs/settings.md) réunissent les préférences du compte et de chaque application. La navigation de l’accueil propose Réglages ; son footer commun contient le compte et la déconnexion. Depuis la bibliothèque, le menu du nom ouvre aussi les réglages. Les liens Réglages des applications ouvrent leur section directement.

Cuisine permet aussi l’[import web interactif avec relecture IA](docs/recipes.md#importer-une-recette-depuis-le-web), dans la langue du compte. Le déploiement inclut les services navigateur et proxy privés de l’[ADR 010](docs/decisions/010-import-web-recettes.md).

## Patrimoine

L’application [Patrimoine](docs/wealth.md), activable sur `/wealth`, rassemble comptes, actifs et dettes. Types personnalisables, saisie manuelle groupée en euros, échéanciers mensuels corrigeables, relevés datés et graphiques d’évolution. [API](docs/wealth-api.md).

Patrimoine dispose aussi de sept capacités Life AI, huit métriques Habitudes et 60 quêtes : seules les premières confirmations de relevés non vides rapportent des points, indépendamment des montants. Son badge et ses jours d’utilisation réutilisent la progression commune. [Intégrations et réglages](docs/wealth.md#suivi-quetes-et-reglages).

## Notes

[Notes](docs/notes.md) propose un espace de rédaction inspiré de Notion : pages imbriquées, éditeur riche par blocs, commandes slash, images privées, favoris, recherche, modèles, historique et import/export Markdown. Interface LifeOS FR/EN, désactivée par défaut sur `/notes`. [API](docs/notes-api.md) · [ADR 012 et usage commercial](docs/decisions/012-editeur-notes.md).

**Agenda** (`/agenda`), dixième application, propose semaine/jour, rendez-vous, blocs récurrents et tâches assignées par occurrence. [Guide FR/EN](docs/agenda.md) · [API](docs/agenda-api.md) · [ADR approuvée](docs/decisions/013-agenda-ressources-planifiables.md).
