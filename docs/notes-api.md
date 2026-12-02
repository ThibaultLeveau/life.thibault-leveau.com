# API Notes

Toutes les routes ci-dessous sont préfixées par `/api/v1/notes`. Elles exigent une session et l'activation personnelle de Notes. Les mutations exigent aussi le jeton CSRF et une origine autorisée. Voir [API commune](api.md) et [OpenAPI](https://life.thibault-leveau.com/api/docs).

| Méthode et route | Contrat et comportement |
| --- | --- |
| `GET /state` | Version d'espace, résumés de toutes les pages, préférences et octets d'images. |
| `GET /search?q=&offset=0&limit=50&include_archived=false` | Recherche titres/texte/étiquettes ; `limit` 1–100, `q` 200 caractères, `offset` 0–100 000. Retour `{pages,total}`. |
| `GET /templates` | Six modèles de rédaction dans la langue du compte. Aucun contenu personnel créé par la lecture. |
| `POST /pages` | Création avec UUID `id` fourni par le client, `parent_id` facultatif et champs de page ; 201. Réessayer la même création renvoie la page existante. Réutiliser l'identifiant avec un contenu différent produit 409. |
| `GET /pages/{id}` | Page complète, version, version d'espace et backlinks. |
| `PUT /pages/{id}` | Remplacement des champs de page à `expected_version`. Les champs omis prennent leur défaut ; les clients doivent envoyer la page complète. Aucun effet si inchangée. |
| `PUT /pages/{id}/location` | `{expected_version,parent_id,before_id}` ; déplacer le sous-arbre et placer avant le frère indiqué, ou en fin si `before_id=null`. |
| `PUT /pages/{id}/archive` | `{expected_version,archived}` ; masque/rend le sous-arbre sans supprimer les descendants. Restaurer les parents avant leurs enfants. |
| `POST /pages/{id}/duplicate` | `{id,expected_version,expected_workspace_version,include_children:true}` ; copie indépendante, 201. |
| `GET /pages/{id}/revisions?offset=0&limit=50` | Résumés de versions, plus récente d'abord. |
| `GET /pages/{id}/revisions/{revision_id}` | Version et instantané immuable. |
| `POST /pages/{id}/revisions/{revision_id}/restore` | `{expected_version}` ; nouvelle version de contenu/présentation, sans changement de parent ni d'archive. |
| `PUT /preferences` | `{expected_version,font,full_width,sort}` ; version d'espace (0 si absent), `sort` = `manual`, `updated` ou `title`. |
| `POST /import` | `{id,title:"",markdown,parent_id:null}` ; crée une page depuis du Markdown UTF-8 ; 201. |
| `GET /pages/{id}/export` | `{filename,markdown,document}` ; `document` contient les champs de page utilisables pour un import JSON par `POST /pages`. |
| `POST /images` | `{id,data}` ; `data` est le base64 strict d'une image PNG/JPEG/WebP, sans préfixe data URL. Retour `{id,src,size}`, 201. |
| `GET /images/{id}` | Octets WebP privés, `Cache-Control: no-store`, session/activation/propriétaire requis. |

## Champs et documents

`title` : 200 caractères ; `icon` : 16 caractères ; `cover` : `none`, `sage`, `ocean`, `clay`, `lavender`, `ink` ; `tags` : douze chaînes distinctes de trente caractères ; `favorite`, `is_template`, `locked`, `full_width` : booléens ; `font` : `sans`, `serif`, `mono` ; `content` : document ci-dessous. La chaîne vide est un titre valide, affiché « Sans titre ». À la création et à l’import, `font` et `full_width` omis reprennent les préférences du compte ; les valeurs explicites les remplacent. Une sauvegarde `locked:false` peut déverrouiller et modifier la rédaction atomiquement.

Le document est un arbre JSON Tiptap borné, jamais du HTML : racine `doc` avec au moins un bloc. Blocs : `paragraph`, `heading` (niveau 1–3), `bulletList`, `orderedList`, `taskList`, `blockquote`, `codeBlock`, `horizontalRule`, `table`, `details`, `callout`, `image`. Les listes contiennent `listItem`/`taskItem`, les tableaux `tableRow` puis `tableCell`/`tableHeader`, les blocs dépliables `detailsSummary` et `detailsContent`. Le texte utilise `text` et `hardBreak`, avec marques `bold`, `italic`, `underline`, `strike`, `code`, `highlight`, `link`.

Le serveur valide grammaire, attributs autorisés, tableaux rectangulaires, profondeurs et volumes. Les liens acceptent `https`, `http`, `mailto` ou `/notes?page=<UUID>` du même compte ; les images seulement `/api/v1/notes/images/<UUID>` du propriétaire. Aucun HTML, style arbitraire, JavaScript, URL data ou téléchargement distant. `target` et `rel` des liens sont normalisés. Les références à d'autres comptes ne révèlent pas leurs contenus.

## Contrat Kanban

Le bloc `kanban` s'utilise dans `content` des créations et sauvegardes de page, y compris via Life AI. Il n'a pas d'enfants `content` ni de marques. Ses seuls attributs sont `columns` : une liste ordonnée de 1 à 20 objets `{id,title,cards}`. `cards` est une liste ordonnée d'objets `{id,text}` ; chaque carte possède **un seul texte brut**. Les identifiants de colonnes et cartes sont distincts dans chaque tableau : 1–64 lettres ASCII, chiffres, `_` ou `-`. Titres non blancs de 100 caractères au plus, cartes non blanches de 2 000 caractères au plus et 500 cartes au total par tableau ; champs supplémentaires refusés. Ces textes et objets comptent dans les plafonds globaux de 200 000 caractères, 10 000 nœuds, profondeur 16 et 1 Mo JSON.

Exemple de `content`, utilisable dans `POST /pages` avec un nouvel `id` :

```json
{"type":"doc","content":[{"type":"kanban","attrs":{"columns":[
  {"id":"todo","title":"À faire","cards":[{"id":"idea","text":"Préparer le week-end"}]},
  {"id":"doing","title":"En cours","cards":[]},
  {"id":"done","title":"Terminé","cards":[]}
]}}]}
```

Pour déplacer/réordonner, lire la page, modifier l'ordre des tableaux JSON (retirer une carte de sa colonne puis l'insérer une seule fois à destination), et renvoyer **tous** ses champs dans `PUT /pages/{id}` avec `expected_version`. Ajouter, renommer et supprimer utilisent ce même contrat atomique. Un document invalide renvoie 422 sans écriture ; version périmée ou page verrouillée/archivée : 409. Les titres/cartes alimentent recherche et extraits. JSON, duplication, versions et sauvegardes préservent les identifiants et l'ordre. Markdown convertit les colonnes en titres et les cartes en listes textuelles ; son réimport n'infère pas un tableau.

## Exemple indépendant de l'interface

Après la connexion décrite dans l'API commune, utiliser le cookie et le jeton de la session :

```bash
curl -b cookies.txt -H "X-CSRF-Token: $CSRF" \
  -H 'Content-Type: application/json' -X PUT \
  https://life.thibault-leveau.com/api/v1/applications/notes \
  -d '{"enabled":true}'

curl -b cookies.txt -H "X-CSRF-Token: $CSRF" \
  -H 'Content-Type: application/json' \
  https://life.thibault-leveau.com/api/v1/notes/pages \
  -d '{"id":"a4af908b-6e22-4ac4-971c-1b9b6de1a2c4","title":"Mes idées","content":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Une idée à conserver."}]}]}}'

curl -b cookies.txt \
  'https://life.thibault-leveau.com/api/v1/notes/search?q=id%C3%A9e&limit=20'
```

Choisir un nouvel UUID pour chaque nouvelle page ; conserver le même pour réessayer une création dont la réponse a été perdue. Pour modifier, lire la page, conserver tous ses champs métier et fournir sa dernière `version` dans `expected_version`. Un conflit nécessite une relecture ou une nouvelle page ; ne pas réessayer aveuglément avec une version remplacée.

## Erreurs et concurrence

401 : connexion absente/expirée ; 403 : CSRF/origine invalide ou application désactivée ; 404 : page, référence, image ou version inaccessible ; 409 : version obsolète, limite d'espace/images, parent incompatible, page archivée ou verrouillée ; 422 : document, fichier, bornes ou contrat invalide. Les messages sont localisés. Une erreur de validation ne crée ni page partielle ni révision.

Les mutations sont sérialisées par propriétaire, dans une transaction PostgreSQL. La version d'une page protège sa rédaction. Le déplacement conserve le contenu et réordonne les positions des frères ; la version d'espace protège les préférences et copies de sous-arbres. Les sauvegardes identiques ne créent pas de version supplémentaire. Les mises à jour concurrentes d'une même page ne peuvent pas réussir toutes les deux avec la même version.

## Life AI et sauvegardes

Quinze capacités Notes couvrent les routes métier ci-dessus, avec les mêmes services et sorties, et aperçu/confirmation de chaque mutation. L'import/création porte aussi une précondition d'espace. Les deux routes binaires d'images restent des opérations techniques directes, explicitement exclues des outils du modèle. Les contrôles de conversation restent dans Life AI.

Les [données Notes](donnees.md#notes) et leurs [sauvegardes](sauvegardes.md#notes) comprennent pages, versions, liens, préférences et images. Les [limites et différences de formats](notes.md#images-et-echanges-de-fichiers) s'appliquent aussi aux appels API.
