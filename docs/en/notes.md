# Notes

Notes is your personal writing space: connected pages, a page tree and a block editor inside LifeOS. Enable **Notes** in the application library, then open `/notes`. It is disabled by default. Your writing is never automatically translated.

![Notes library on a synthetic account.](../assets/screenshots/en/notes-library.png)

## Write and keep your progress

Create a page with **New page**, the sidebar `+`, or `Ctrl/⌘ + Shift + N`. Add a title and start writing. Autosave starts after roughly one second without an edit. **Saved** confirms a server response; **Saving…** and **Unsaved changes** describe pending work. `Ctrl/⌘ + S` saves immediately.

If the connection fails, your draft stays in this tab's memory. Retry, explicitly reload the server version, or **save as a new page**. Changes from another tab produce an explicit conflict and are never silently overwritten. Switching pages waits for saving; external navigation, language changes, signing out and closing the tab protect pending work. There is no offline copy: closing the tab after discarding the draft loses it.

![Notes editor with a cover and structured writing.](../assets/screenshots/en/notes-editor.png)

## Compose a page

The formatting toolbar provides bold, italic, underline, strikethrough, inline code, highlighting and links. `Ctrl/⌘ + B`, `I`, `U`, `Z`, and the undo/redo buttons work while writing.

Type `/` at the start of a paragraph to choose a block. Filter by name, use the arrows and Enter; Escape closes the menu. **Insert a block** offers the same choices: text, three heading levels, bullet/numbered/check lists, quote, callout, toggle, code, table, divider and image. Markdown shortcuts (`#`, `##`, `-`, `1.`, `>`, triple backticks, `[ ]`) also work.

Move a block by its handle. The controls below the editor also move up/down, duplicate or delete the block containing the cursor, using a keyboard or touch. Contextual table controls add/remove rows and columns, merge/split cells and toggle the header. **On this page** provides a clickable heading outline.

**Customize page** chooses an icon, cover, default/serif/mono typography, full width and up to twelve tags. **Lock editing** prevents accidental writing changes; favorites remain available. This is a personal editing convenience, not an additional permission or sharing role.

## Organize and find

The sidebar shows pages and subpages. A page's `+` creates a child; chevrons expand/collapse the tree. **Move** chooses a parent and a sibling position. Cycles and more than twelve nested pages are rejected. **Duplicate** copies the active subtree, its images and internal links, redirecting links between copied pages. Copies are unlocked and do not automatically become templates or favorites.

The library combines recent pages, all pages and a tag filter. The star adds a page to **Favorites**. `Ctrl/⌘ + K` searches titles, writing and tags, excluding archived pages by default. Results support keyboard navigation. Links can point to another private page, which shows **Links to this page**. Use `Ctrl/⌘ + click` to follow a link while editing.

## Templates and history

Six starter templates are available in French and English: meeting, project, journal, reading, weekly reflection and knowledge. Choosing one creates a personal page. **Save as template** makes a page reusable under **Your templates**. Using a personal template creates an independent copy.

Each meaningful save keeps a dated, immutable server revision. **Version history** lists fifty revisions per result page and previews their writing. **Restore this revision** creates a new revision without deleting older content. Restoration covers content and presentation, without moving or archiving the page. Server revisions are separate from local editor undo.

![Previewing an earlier revision.](../assets/screenshots/en/notes-history.png)

## Images and file exchange

Upload PNG, JPEG or WebP images up to 5 MB and 16 million pixels. The server validates and re-encodes them as WebP, reduces dimensions to at most 2,400 pixels and strips metadata. Images stay private in PostgreSQL and become inaccessible when Notes is disabled. Pasted image files open the file chooser; remote pasted/imported images are never automatically downloaded. The account limit is 100 MB of images. Images remain available for revisions and copies.

**Import** accepts UTF-8 Markdown (`.md`, `.markdown`, `.txt`) or a JSON document exported from Notes. The first Markdown heading becomes the page title. Raw HTML stays as text; external images become links. Heading levels 4–6 become level 3. JSON import preserves blocks and presentation; private references must belong to the same account.

**Export Markdown** provides a readable file. Markdown simplifies underline, highlighting, callouts, toggles and merged cells. **Export JSON document** preserves the document and its presentation. Neither page export includes subpages or older revisions; image links stay private and require the account session. For a complete backup including images and history, use the [PostgreSQL backup](sauvegardes.md#notes).

## Archive, settings and limits

Archiving hides a page and its descendants without erasing writing, dates or revisions. Restore the parent first from **Archive**; children archived separately remain archived. Disabling Notes also preserves all data and preferences. Permanent deletion is not offered.

Notes [settings](settings.md) define typography and width for new pages, plus sidebar sorting. Each page keeps its own values. The shared footer provides the library, documentation in the account language, theme, language and sign-out.

![Notes at a 320-pixel viewport.](../assets/screenshots/en/notes-mobile.png)

This release focuses on writing and organization. It does not include databases, live collaboration, public publishing, offline synchronization or AI generation inside the editor. Life AI can read and modify notes through documented capabilities, with previews and confirmation for writes. Writing does not earn points.

Limits: 2,000 pages per account including archives; twelve page levels; 200,000 characters, 10,000 nodes, sixteen block levels and 1 MB of JSON per document; tables up to 100 rows and 50 columns; twelve tags of thirty characters. History is not automatically purged and should be monitored through backups. Search is bounded by the account's data, without an external index.

Every operation is available through the [Notes API](notes-api.md). Selected Tiptap packages use MIT, allowing commercial use with the required notices bundled in the app; see [ADR 012](decisions/012-editeur-notes.md).
