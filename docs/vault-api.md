# API Documents

Préfixe `/api/v1/vault`. Toutes les routes exigent session, propriétaire et activation `vault` ; toutes les mutations exigent origine autorisée et `X-CSRF-Token`. [OpenAPI](https://life.thibault-leveau.com/api/docs) décrit les schémas fermés et bornes exactes. Les réponses privées portent `Cache-Control: no-store`. Les données métier et erreurs suivent la langue du compte.

| Méthode et route | Opération |
| --- | --- |
| `GET /overview` | Dossiers, étiquettes, compteurs, quota, formats, limites et préférence |
| `PUT /preferences` | `{"view":"list"}` ou `grid` |
| `POST /folders` | `name`, `parent_id` facultatif |
| `PUT /folders/{id}` | `name`, `parent_id`, `expected_version` |
| `DELETE /folders/{id}?expected_version=1` | Supprimer un dossier vide ; réponse 204 |
| `GET /documents` | Recherche et pagination |
| `GET /documents/{id}` | Métadonnées, version actuelle, versions, 100 événements récents et texte extrait courant |
| `PUT /documents/{id}` | Métadonnées complètes et `expected_version` |
| `POST /files?filename=…` | Corps binaire brut, réponse 201 ; `folder_id` facultatif |
| `POST /files?filename=…&document_id=…&expected_version=…` | Ajouter une version ; aucun `folder_id` |
| `GET /documents/{id}/content` | Télécharger l’original courant |
| `GET /documents/{id}/content?revision=1` | Télécharger une version conservée |
| `GET /documents/{id}/content?preview=true` | Rendu inline uniquement pour PDF/images validés |
| `POST /documents/batch` | Mutation atomique de documents et/ou dossiers versionnés (dossiers : déplacement seulement) |

## Recherche et métadonnées

`q` (200 caractères), `view=all|recent|favorites|unfiled|expiring|trash`, `kind=all|pdf|image|office|text`, `sort=updated|created|name|size|expiry`, `folder_id`, `tag`, `offset` (0–100 000), `limit` (1–100, défaut 40). La réponse est `{items,total,offset,limit}`. Ordre secondaire stable par UUID. Un dossier sélectionne ses documents directs. Recherche SQL littérale sur titre, notes, étiquettes, nom original et texte courant ; accents conservés. Une recherche ne renvoie pas les octets ni le texte extrait.

L’édition remplace `title` (1–200), `notes` (0–5 000), `tags` (12 × 1–40), `folder_id`, `favorite`, `document_date`, `expires_on` (dates 1900–2199), avec `expected_version >= 1`. Un identifiant de propriétaire fourni est refusé. `created_at` est préservé ; toute mutation incrémente `version` et actualise `updated_at`.

```bash
# cookie et CSRF obtenus via l'API de connexion commune
curl --fail-with-body --cookie cookies.txt -H "X-CSRF-Token: $CSRF" \
  -H 'Content-Type: application/octet-stream' --data-binary @contrat.pdf \
  'https://life.thibault-leveau.com/api/v1/vault/files?filename=contrat.pdf'

curl --fail-with-body --cookie cookies.txt \
  'https://life.thibault-leveau.com/api/v1/vault/documents?q=assurance&kind=pdf&limit=20'

curl --fail-with-body --cookie cookies.txt \
  'https://life.thibault-leveau.com/api/v1/vault/documents/DOCUMENT_ID/content?revision=1' \
  --output contrat-original.pdf
```

## Lots et conflits

```json
{
  "documents": [{"id":"UUID_DU_DOCUMENT","expected_version":3}],
  "action":"move",
  "folder_id":"UUID_DU_DOSSIER"
}
```

Actions : `move`, `favorite`, `unfavorite`, `trash`, `restore`, `delete`. `restore`/`delete` exigent la corbeille, les autres actions un document actif. `delete` efface aussi les versions et l’historique. Réponse : `{"affected":1}`. Tout propriétaire, cycle de vie ou numéro de version invalide annule le lot. Des UUID en double sont refusés. Les mutations n’effectuent pas de réessai implicite.

## Admission et erreurs

L’admission réserve le quota sous verrou propriétaire avant lecture du corps. Le verrou est libéré durant lecture/extraction ; session, CSRF, activation, propriétaire et version sont revalidés avant commit. Le corps est lu au plus 45 secondes, extraction isolée limitée à 20 secondes, 12 secondes CPU et 768 Mio d’espace virtuel. Une réservation expirée (5 minutes) est libérée au prochain import ; les erreurs libèrent immédiatement leur réservation. Quota de 512 Mio incluant réservations, versions et corbeille. `Content-Length` est contrôlé ; son absence réserve 25 Mio. Les formats et limites sont détaillés dans le [guide](vault.md).

Codes : 401 session absente/expirée ; 403 CSRF/origine/application désactivée ; 404 objet ou version non possédé/inconnu ; 408 import expiré ; 409 conflit, doublon exact, limites document/version/dossier ou cycle de vie ; 413 taille/quota ; 415 aperçu incompatible ; 422 contrat, format, fichier actif/invalide/complexe ; 429 deux imports déjà actifs. Les champs inconnus sont refusés. Les téléchargements utilisent un nom RFC 5987, `nosniff` et une CSP sandbox ; aucun lien public ni stockage navigateur persistant.

## Life AI

Les neuf capacités d’organisation utilisent les mêmes services et préconditions que l’API. Les écritures demandent un aperçu et une confirmation. Les détails retournés à Life AI sont volontairement limités aux métadonnées : texte extrait, octets et événements ne sont pas envoyés au modèle. Les deux opérations techniques d’import/téléchargement restent réservées à l’utilisateur direct et sont exclues explicitement du contrat de capacités. Aucune progression artificielle n’est attribuée au stockage de documents.

## Correspondance de l’explorateur avec l’API

Mes fichiers à la racine utilise `GET /documents?view=unfiled`, un dossier `GET /documents?folder_id=UUID`, Tous les documents et la recherche depuis la racine `view=all`. La valeur `view=files` dans l’URL de l’interface est un état de navigation, pas une valeur d’énumération API. `GET /overview` fournit l’arbre (`parent_id`) et les compteurs de documents directs. La création fournit le `parent_id` courant ; la racine vaut `null`.

Le glisser-déposer et la fenêtre Déplacer utilisent `POST /documents/batch` avec `action=move`, ou `PUT /folders/{id}` avec `name`, `parent_id` et `expected_version`. Déplacer un dossier conserve descendants, identifiants, versions, dates et octets de ses documents. Cycles/profondeur invalide : 422 ; nom frère déjà pris ou version périmée : 409. Aucun changement de schéma, stockage, migration ni procédure de sauvegarde.

```bash
# Déplacer un dossier à la racine ; reprendre sa version actuelle depuis /overview.
curl --fail-with-body --cookie cookies.txt -H "X-CSRF-Token: $CSRF" \
  -H 'Content-Type: application/json' -X PUT \
  --data '{"name":"Contrats","parent_id":null,"expected_version":2}' \
  'https://life.thibault-leveau.com/api/v1/vault/folders/ID_DOSSIER'
```

## Liste compacte et déplacements mixtes

`PUT /preferences` avec `{"view":"list"}` pilote les lignes compactes de dossiers et documents ; `grid` utilise des cartes. La sélection et son rectangle restent transitoires, sans stockage navigateur ni ressource API supplémentaire.

`POST /documents/batch` accepte aussi `folders: [{"id":"UUID_DOSSIER","expected_version":2}]`, facultatif et réservé à `action: "move"`. `documents` peut être omis pour un lot de dossiers ; au moins un tableau doit être non vide. Chaque tableau accepte jusqu’à 100 références uniques. `folder_id` est la destination commune (`null` pour la racine). Propriétaires, versions, destination, noms frères, cycles et profondeur de huit niveaux sont contrôlés dans la même transaction. Toute erreur annule le lot entier, y compris les déplacements de dossiers déjà validés. Un dossier déjà à destination reste inchangé. `affected` compte les dossiers modifiés et les documents soumis. Contenu, descendants et historique documentaire sont conservés. Les autres actions refusent `folders` non vide avec 422. Aucune migration ni modification de sauvegarde/restauration.

```json
{
  "documents": [{"id":"UUID_DOCUMENT","expected_version":3}],
  "folders": [{"id":"UUID_DOSSIER","expected_version":2}],
  "action":"move",
  "folder_id":"UUID_DESTINATION"
}
```
