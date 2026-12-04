# Documents API

Prefix `/api/v1/vault`. Every route requires a session, owner access and enabled `vault`; mutations also require an allowed origin and `X-CSRF-Token`. [OpenAPI](https://life.thibault-leveau.com/api/docs) describes closed schemas and exact bounds. Private responses use `Cache-Control: no-store`. Errors follow the account language.

| Method and route | Operation |
| --- | --- |
| `GET /overview` | Folders, tags, counts, quota, formats, limits and preference |
| `PUT /preferences` | `{"view":"list"}` or `grid` |
| `POST /folders` | `name`, optional `parent_id` |
| `PUT /folders/{id}` | `name`, `parent_id`, `expected_version` |
| `DELETE /folders/{id}?expected_version=1` | Delete an empty folder; 204 response |
| `GET /documents` | Search and pagination |
| `GET /documents/{id}` | Metadata, current revision, versions, latest 100 events and current extracted text |
| `PUT /documents/{id}` | Complete metadata and `expected_version` |
| `POST /files?filename=…` | Raw binary body, 201 response; optional `folder_id` |
| `POST /files?filename=…&document_id=…&expected_version=…` | Add a version; no `folder_id` |
| `GET /documents/{id}/content` | Download the current original |
| `GET /documents/{id}/content?revision=1` | Download a retained version |
| `GET /documents/{id}/content?preview=true` | Inline rendering for validated PDF/images only |
| `POST /documents/batch` | Atomic mutation of versioned documents and/or folders (folders: move only) |

## Search and metadata

Parameters: `q` (200 characters), `view=all|recent|favorites|unfiled|expiring|trash`, `kind=all|pdf|image|office|text`, `sort=updated|created|name|size|expiry`, `folder_id`, `tag`, `offset` (0–100,000), `limit` (1–100, default 40). Response: `{items,total,offset,limit}`. UUID is the stable secondary ordering key. A folder selects direct documents. Literal SQL substring search covers title, notes, tags, original name and current extracted text, preserving accents. Search results contain neither original bytes nor extracted text.

Editing replaces `title` (1–200), `notes` (0–5,000), `tags` (12 × 1–40), `folder_id`, `favorite`, `document_date` and `expires_on` (1900–2199 dates), with `expected_version >= 1`. Supplying an owner ID is rejected. `created_at` is preserved; every mutation increments `version` and updates `updated_at`.

```bash
# cookie and CSRF come from the shared sign-in API
curl --fail-with-body --cookie cookies.txt -H "X-CSRF-Token: $CSRF" \
  -H 'Content-Type: application/octet-stream' --data-binary @contract.pdf \
  'https://life.thibault-leveau.com/api/v1/vault/files?filename=contract.pdf'

curl --fail-with-body --cookie cookies.txt \
  'https://life.thibault-leveau.com/api/v1/vault/documents?q=insurance&kind=pdf&limit=20'

curl --fail-with-body --cookie cookies.txt \
  'https://life.thibault-leveau.com/api/v1/vault/documents/DOCUMENT_ID/content?revision=1' \
  --output original-contract.pdf
```

## Batches and conflicts

```json
{
  "documents": [{"id":"DOCUMENT_UUID","expected_version":3}],
  "action":"move",
  "folder_id":"FOLDER_UUID"
}
```

Actions: `move`, `favorite`, `unfavorite`, `trash`, `restore`, `delete`. `restore`/`delete` require trash; the others require active documents. `delete` also removes revisions and activity. Response: `{"affected":1}`. Any invalid owner, lifecycle or version cancels the entire batch. Duplicate UUIDs are rejected. Mutations never retry implicitly.

## Admission and errors

Admission reserves quota under the owner lock before reading the body. The lock is released during reading/extraction; session, CSRF, activation, owner and version are revalidated before committing. Body reading is limited to 45 seconds. Isolated extraction is limited to 20 seconds, 12 CPU seconds and 768 MiB virtual address space. Expired reservations (5 minutes) are reclaimed at the next upload; failures release theirs immediately. The 512 MiB quota includes reservations, versions and trash. `Content-Length` is checked; an absent header reserves 25 MiB. See the [guide](vault.md) for formats and limits.

Status codes: 401 absent/expired session; 403 CSRF/origin/disabled app; 404 unknown or unowned object/version; 408 expired upload; 409 conflict, exact duplicate, document/version/folder limits or lifecycle; 413 size/quota; 415 incompatible preview; 422 contract, format, active/invalid/complex file; 429 two uploads already active. Unknown fields are rejected. Downloads use RFC 5987 filenames, `nosniff` and sandbox CSP; no public links or persistent browser storage.

## Life AI

Nine organization capabilities share API services and preconditions. Writes require preview and confirmation. Details returned to Life AI deliberately contain metadata only: extracted text, bytes and events are not sent to the model. The two technical binary upload/download operations remain direct-user controls, explicitly excluded from the capabilities contract. Document storage awards no artificial progression points.

## Folder explorer API mapping

The interface uses the existing versioned contracts: root My files maps to `GET /documents?view=unfiled`; a folder to `GET /documents?folder_id=UUID`; All documents and a root search use `view=all`. The interface's `view=files` URL value is navigation state, not an API enum. `GET /overview` provides the folder tree (`parent_id`) and direct document counts. Folder creation supplies the current `parent_id`; the root is `null`.

Drag-and-drop and the Move dialog both use `POST /documents/batch` with `action=move`, or `PUT /folders/{id}` with `name`, `parent_id` and `expected_version`. Moving a folder preserves descendants and document IDs, versions, dates and original bytes. Cycles/depth violations return 422; duplicate sibling names and stale versions return 409. No new schema, storage, migration or backup procedure is required.

```bash
# Move a folder to the root; use its current version from /overview.
curl --fail-with-body --cookie cookies.txt -H "X-CSRF-Token: $CSRF" \
  -H 'Content-Type: application/json' -X PUT \
  --data '{"name":"Contracts","parent_id":null,"expected_version":2}' \
  'https://life.thibault-leveau.com/api/v1/vault/folders/FOLDER_ID'
```

## Compact list and mixed moves

`PUT /preferences` with `{"view":"list"}` controls the compact folder and document rows; `grid` uses cards. Selection and its rectangle are transient UI state, without browser storage or a separate API resource.

`POST /documents/batch` additionally accepts optional `folders: [{"id":"FOLDER_UUID","expected_version":2}]` for `action: "move"` only. `documents` may be omitted for a folder-only move; at least one of the arrays must be nonempty. Each array allows up to 100 unique references. `folder_id` is the common destination (`null` for the root). Every owner, version, destination, duplicate sibling name, cycle and eight-level depth constraint is checked in the same transaction. Any failure rolls back the entire batch, including previously validated folder moves. A folder already at the destination is unchanged. `affected` counts changed folders plus the submitted documents. Folder contents, descendants and document history are preserved. Other actions reject nonempty `folders` with 422. No migration or backup/restore change is required.

```json
{
  "documents": [{"id":"DOCUMENT_UUID","expected_version":3}],
  "folders": [{"id":"FOLDER_UUID","expected_version":2}],
  "action":"move",
  "folder_id":"DESTINATION_UUID"
}
```
