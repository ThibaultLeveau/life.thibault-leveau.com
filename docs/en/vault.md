# Documents

Your personal vault brings invoices, contracts, records and keepsakes together at `/vault`. Enable **Documents** in the [library](applications.md). Documents belong to your account; disabling the app preserves them.

![The desktop document vault with synthetic folders and documents.](../assets/screenshots/en/vault-overview.png)

## Add and find

Choose **Add documents**, select a folder and pick up to 30 files. Drag and drop works on the page and in the upload dialog. Each file has its own result; failed items can be retried. Exact copies of a retained file, including previous versions and trash, are rejected to prevent duplicates.

Search covers the title, original filename, notes, tags and extracted text of the current version. It is case-insensitive, accent-sensitive and matches literal substrings: `%` and `_` are ordinary characters. Combine file type, tag, folder and view filters. Results are paginated (40 per page in the interface). Press `/` outside a form to focus search.

**Recently added** covers the last 30 days. **Unfiled** shows documents without a folder. **Expiring soon** includes expired documents and those due within 30 days (Europe/Paris server date); this filter does not send notifications. **Favorites** keeps useful documents close. Sort by last updated, date added, name, size or expiry. The account API persists list/grid display.

## Organize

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
