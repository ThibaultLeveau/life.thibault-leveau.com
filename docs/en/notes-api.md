# Notes API

Every route below is prefixed by `/api/v1/notes`. All require a session and personal Notes activation. Mutations also require CSRF and an allowed origin. See the [common API](api.md) and [OpenAPI](https://life.thibault-leveau.com/api/docs).

| Method and route | Contract and behavior |
| --- | --- |
| `GET /state` | Workspace version, all page summaries, preferences and stored image bytes. |
| `GET /search?q=&offset=0&limit=50&include_archived=false` | Search titles/text/tags; `limit` 1–100, `q` up to 200 characters, `offset` 0–100,000. Returns `{pages,total}`. |
| `GET /templates` | Six starter templates in the account language; reads do not create personal content. |
| `POST /pages` | Create using a client-provided UUID `id`, optional `parent_id` and page fields; 201. Retrying the same creation returns the existing page. Reusing the ID for different content returns 409. |
| `GET /pages/{id}` | Complete page, page/workspace versions and backlinks. |
| `PUT /pages/{id}` | Replace page fields at `expected_version`. Omitted fields use their defaults; clients must send complete page fields. No change if identical. |
| `PUT /pages/{id}/location` | `{expected_version,parent_id,before_id}`; move the subtree before the named sibling, or append when `before_id=null`. |
| `PUT /pages/{id}/archive` | `{expected_version,archived}`; hide/restore the subtree without deleting descendants. Restore parents first. |
| `POST /pages/{id}/duplicate` | `{id,expected_version,expected_workspace_version,include_children:true}`; independent copy, 201. |
| `GET /pages/{id}/revisions?offset=0&limit=50` | Revision summaries, newest first. |
| `GET /pages/{id}/revisions/{revision_id}` | Immutable historical snapshot. |
| `POST /pages/{id}/revisions/{revision_id}/restore` | `{expected_version}`; new content/presentation revision, without changing parent/archive state. |
| `PUT /preferences` | `{expected_version,font,full_width,sort}`; workspace version (0 if absent); `sort` is `manual`, `updated` or `title`. |
| `POST /import` | `{id,title:"",markdown,parent_id:null}`; create a page from UTF-8 Markdown; 201. |
| `GET /pages/{id}/export` | `{filename,markdown,document}`; `document` contains page fields for JSON import through `POST /pages`. |
| `POST /images` | `{id,data}`; strict base64 PNG/JPEG/WebP bytes without a data URL prefix. Returns `{id,src,size}`, 201. |
| `GET /images/{id}` | Private WebP bytes with `Cache-Control: no-store`; requires session, activation and ownership. |

## Fields and documents

`title`: 200 characters; `icon`: 16; `cover`: `none`, `sage`, `ocean`, `clay`, `lavender`, `ink`; `tags`: twelve distinct strings of thirty characters; `favorite`, `is_template`, `locked`, `full_width`: booleans; `font`: `sans`, `serif`, `mono`; `content`: the document below. Empty titles are valid and display as “Untitled”. When creating or importing, omitted `font` and `full_width` use account preferences; explicit values override them. A save with `locked:false` may unlock and edit the writing atomically.

Documents are bounded Tiptap JSON trees, never HTML. A `doc` root contains at least one block. Blocks: `paragraph`, `heading` (levels 1–3), `bulletList`, `orderedList`, `taskList`, `blockquote`, `codeBlock`, `horizontalRule`, `table`, `details`, `callout`, `image`. Lists contain `listItem`/`taskItem`; tables contain `tableRow` and `tableCell`/`tableHeader`; toggles contain `detailsSummary` and `detailsContent`. Inline content uses `text` and `hardBreak`, with `bold`, `italic`, `underline`, `strike`, `code`, `highlight` and `link` marks.

The server validates grammar, allowed attributes, rectangular tables, depth and size. Links accept `https`, `http`, `mailto`, or owned `/notes?page=<UUID>` references. Images only accept owned `/api/v1/notes/images/<UUID>` paths. No HTML, arbitrary styles, JavaScript, data URLs or remote downloads. Link `target`/`rel` are normalized. References to other accounts do not disclose their contents.

## Kanban contract

The `kanban` block is accepted in page creation/save `content`, including through Life AI. It has no `content` children or marks. Its only attribute is `columns`: an ordered array of 1–20 `{id,title,cards}` objects. `cards` is an ordered array of `{id,text}` objects; each card has **one plain-text field**. Column and card IDs are unique within each board: 1–64 ASCII letters, digits, `_`, or `-`. Titles must be nonblank and at most 100 characters; card text must be nonblank and at most 2,000 characters, with at most 500 cards per board. Extra fields are rejected. Text and objects count toward the document's overall 200,000-character, 10,000-node, depth-16, and 1 MB JSON limits.

Example `content`, usable in `POST /pages` with a new `id`:

```json
{"type":"doc","content":[{"type":"kanban","attrs":{"columns":[
  {"id":"todo","title":"To do","cards":[{"id":"idea","text":"Plan the weekend"}]},
  {"id":"doing","title":"In progress","cards":[]},
  {"id":"done","title":"Done","cards":[]}
]}}]}
```

To move/reorder, read the page, change the array order (remove a card from its column and insert it exactly once at the destination), then send **all** page fields to `PUT /pages/{id}` with `expected_version`. Adding, renaming, and deleting use this same atomic contract. Invalid documents return 422 without writes; stale versions or locked/archived pages return 409. Titles/cards feed search and excerpts. JSON, duplication, revisions, and backups preserve IDs and order. Markdown converts columns to headings and cards to text lists; reimport does not infer a board.

## Example without the interface

After signing in as described in the common API, use the session cookie and CSRF token:

```bash
curl -b cookies.txt -H "X-CSRF-Token: $CSRF" \
  -H 'Content-Type: application/json' -X PUT \
  https://life.thibault-leveau.com/api/v1/applications/notes \
  -d '{"enabled":true}'

curl -b cookies.txt -H "X-CSRF-Token: $CSRF" \
  -H 'Content-Type: application/json' \
  https://life.thibault-leveau.com/api/v1/notes/pages \
  -d '{"id":"a4af908b-6e22-4ac4-971c-1b9b6de1a2c4","title":"My ideas","content":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"An idea worth keeping."}]}]}}'

curl -b cookies.txt \
  'https://life.thibault-leveau.com/api/v1/notes/search?q=idea&limit=20'
```

Choose a new UUID for every new page; retain it when retrying a creation whose response was lost. To edit, read the page, retain all business fields and send the latest `version` as `expected_version`. Conflicts require a fresh read or a new page; never blindly replace the expected version and retry an overwrite.

## Errors and concurrency

401: missing/expired session; 403: invalid CSRF/origin or disabled application; 404: unavailable page, reference, image or revision; 409: stale version, workspace/image quota, incompatible parent, archived or locked page; 422: invalid document, file, bounds or contract. Messages are localized. Validation failures do not leave partial pages or revisions.

Writes are serialized by owner inside PostgreSQL transactions. Page versions protect writing. Moving preserves content while reordering sibling positions; workspace versions protect preferences and subtree duplication. Identical saves do not create revisions. Concurrent changes to the same page cannot both succeed at the same expected version.

## Life AI and backups

Fifteen Notes capabilities cover the business routes above using the same services and outputs, with preview/confirmation for every mutation. Creation/import also carry workspace preconditions. Both binary image routes remain direct-user technical operations explicitly excluded from model tools. Conversation controls remain in Life AI.

[Notes data](donnees.md#notes) and [backups](sauvegardes.md#notes) include pages, revisions, links, preferences and images. [Format limitations](notes.md#images-and-file-exchange) also apply to API clients.
