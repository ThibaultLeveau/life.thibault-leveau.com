# Documents

Your personal vault brings invoices, contracts, records and keepsakes together at `/vault`. Enable **Documents** in the [library](applications.md). Documents belong to your account; disabling the app preserves them.

![The desktop document vault with synthetic folders and documents.](../assets/screenshots/en/vault-overview.png)

## Add and find

Choose **Add files** (or **Add documents** in an empty view), select a folder and pick up to 30 files. Drag and drop works on the page and in the upload dialog. Each file has its own result; failed items can be retried. Exact copies of a retained file, including previous versions and trash, are rejected to prevent duplicates.

Search covers the title, original filename, notes, tags and extracted text of the current version. It is case-insensitive, accent-sensitive and matches literal substrings: `%` and `_` are ordinary characters. Combine file type, tag, folder and view filters. Results are paginated (40 per page in the interface). Press `/` outside a form to focus search.

**Recently added** covers the last 30 days. **Unfiled** shows documents without a folder. **Expiring soon** includes expired documents and those due within 30 days (Europe/Paris server date); this filter does not send notifications. **Favorites** keeps useful documents close. Sort by last updated, date added, name, size or expiry. The account API persists list/grid display.

## Browse folders

**My files** is the vault home: top-level folders and documents stored at the root. Opening a folder shows its immediate subfolders and documents. **All documents** keeps the cross-folder view. Searching from My files at the root searches the entire vault; inside a folder, search covers its direct documents only.

Use the breadcrumbs to return to any parent or My files. The sidebar provides a collapsible folder hierarchy, also available through the shared navigation button on mobile. Browser Back/Forward restores the visited location. Folders remain visible even without direct documents.

**New folder** uses the current location. **Parent folder** displays the selected path: expand it to browse one level at a time, filter the current location’s children, and go up using breadcrumbs. Confirm with **Use this location**. Uploads and document details use the same folder browser; there is no dropdown of every folder.

![A folder with its child folder and direct documents.](../assets/screenshots/en/vault-folder.png)

## Compact list and multiple selection

**List view** displays folders followed by documents as compact rows, with names, useful details and an always available **⋯** menu. On desktop, documents also expose favorite and download actions directly. **Grid view** keeps cards. The choice applies to both folders and documents and is saved to your account across reloads.

Check folders or documents, or use **Select this page** (visible folders and up to 40 documents). With a keyboard, focus a checkbox and press Space. With a mouse, draw a rectangle from blank space between rows or in their margins to select intersecting items. **Ctrl**, **⌘** or **Shift** adds to the current selection. The page scrolls as the pointer approaches the screen edge. **Esc** during the gesture restores the previous selection; afterwards, Esc or the close button clears it. Dragging a row still moves the item.

![Compact list and actions for selected folders and documents.](../assets/screenshots/en/vault-selection.png)

The action bar stays at the bottom of the screen without shifting rows. Folder selections and mixed folder/document selections support **Move**, placing every item in the same destination in one transaction. Document selections also support adding/removing favorites and moving to trash; in trash, restore or permanently delete them. Folders do not go to trash: individual deletion still requires an empty folder. Selection is temporary and clears when changing folder, filter or page, and after a successful operation.

## Organize and move

On desktop, drag a document or selected documents onto a folder card, a sidebar folder, or a breadcrumb ancestor. Drop on **My files** to return to the root. Folder cards can also be dragged into other folders, preserving their entire subtree and documents. Valid targets are highlighted. Moving into the same location, into oneself or a descendant, or beyond eight levels is prevented. Files dragged from your device still open the upload queue in the current folder.

On every screen size, **⋯ → Move** opens a destination browser. Browse folders and confirm **Move here**; the chosen path stays visible. **New subfolder** creates a destination inside this dialog. A created folder is saved immediately, even if the move is then cancelled. Opening Move on a selected folder or document moves all checked folders and documents. Documents already at the destination are unchanged.

![Browse the destination one level at a time.](../assets/screenshots/en/vault-move.png)

Right-click, the Menu key, or **Shift+F10** opens the same actions as **⋯**: preview, download, details, move, favorites, new version, and trash. Folder actions include open, create a child, edit, move, and delete. Trash offers restore and permanent deletion.

On mobile, hold for about half a second to open a bottom action sheet. Movement or scrolling cancels the long press; a short tap opens the document. **⋯** also works without a special gesture. Drag-and-drop is designed for a mouse; **Move** is the touch and keyboard alternative. Menus support Up/Down, Home/End, Escape and return focus to the trigger.

A rejected move leaves documents in place and shows the error. After a version conflict, close the dialog and reload before retrying with current versions. Success is shown only after the server confirms the operation.

Create up to 100 folders and eight levels of subfolders. A folder view shows its direct documents and child folders; All documents provides global search. Rename or move a folder from its heading. Cycles and duplicate sibling names are rejected. A folder must be empty, including trashed documents, before deletion.

Open a document to edit its title, folder, notes, document date, expiry date, favorite status and up to twelve tags. Separate tags with commas; tags are lowercased and deduplicated. Personal text is never translated. Concurrent changes produce an explicit conflict rather than silently overwriting data.

Select documents on the current page to move, favorite or trash them. In Trash, restore or permanently delete the selection. Batch operations are atomic: a stale version cancels the entire batch.

## View, download and version

![Preview and details of a synthetic document.](../assets/screenshots/en/vault-document.png)

PNG/JPEG/WebP images have previews. Supported PDFs use the browser’s PDF viewer when available, with a switch to extracted text. Browsers without a PDF viewer show extracted text automatically; scans without text remain downloadable. Other supported formats display extracted text. Downloads always return the **original bytes**, with the original filename stripped of paths and control characters. Details include its SHA-256 checksum.

**Upload a new version** replaces current contents while preserving the title, organization, dates and earlier versions. The Versions tab lets you download each of up to 25 versions. Activity shows the last 100 document operations with their timestamp and version; it is not a download audit. Search does not include previous versions.

## Trash and retention

Trash is never purged automatically. Preview, download and restore its documents, including their versions and original dates. Permanent deletion requires confirmation and removes the document, revisions, extracted text and activity from the active database. Copies in earlier backups follow backup retention. Disabling the app or signing out never deletes server files.

## Mobile, keyboard and privacy

![The 320-pixel vault in dark mode.](../assets/screenshots/en/vault-mobile.png)

![Folder actions in the mobile sheet.](../assets/screenshots/en/vault-actions-mobile.png)

Navigation, theme and language match LifeOS. The interface adapts to 320 px with touch and keyboard controls. Dialogs contain focus, support Escape and return focus. Detail tabs support arrow keys, Home and End. Drafts and active uploads guard language changes, signing out and navigation.

Files and drafts are never stored in localStorage/sessionStorage. Documents have no public links. Original bytes and extracted text are not automatically sent to an AI provider: Life AI capabilities expose metadata search and organization, with confirmation for writes. This is not end-to-end encryption; authorized database and backup administrators can technically access the data.

The **Settings** navigation link opens the Documents section of the shared settings. Documents has no additional business settings or progression calendar; storing and viewing files does not award points.

## Formats and limits

| Limit | Value |
| --- | --- |
| File | 1 byte to 25 MiB |
| Account vault | 512 MiB, including all versions and trash |
| Documents | 2,000, including trash |
| Versions per document | 25 |
| Concurrent account uploads | 2 |
| Indexed text per version | 200,000 characters, first 200 PDF pages |
| Images | Nonanimated PNG, JPEG, WebP, up to 25 million pixels |
| Other formats | PDF, UTF-8 TXT/Markdown/CSV/JSON, macro-free DOCX/XLSX/PPTX |

A status explains partial extraction, encrypted PDFs or missing text. Encrypted PDFs are retained without indexing or preview. Scans and images do not receive OCR. Office extraction does not faithfully reproduce layout, formulas or embedded images; download the original to view those. Active, malformed or overly complex files are rejected. Validation does not replace antivirus scanning. Public sharing, offline synchronization, remote OCR and automatic purging are not included.

[Documents API](vault-api.md) · [Data](donnees.md#document-vault) · [Backups](sauvegardes.md#document-vault)
