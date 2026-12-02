import { useCallback, useEffect, useRef, useState } from "react";
import { ApplicationFooter } from "../../platform/auth/ApplicationFooter";
import {
  navigateLocation,
  onHistoryNavigation,
  useNavigationGuard,
} from "../../platform/navigation";
import { useApiAction, useApiResource } from "../../platform/useApiResource";
import {
  ApplicationSidebar,
  ApplicationTopbar,
} from "../../shared/ui/ApplicationNavigation";
import { ApplicationMark } from "../../shared/ui/ApplicationMark";
import { Dialog, ErrorMessage } from "../../shared/ui/Dialog";
import { tr as common } from "../../shared/i18n";
import { Icon, type IconName } from "../../shared/ui/Icon";
import { contentUrl, vaultApi } from "./api";
import { FolderDialog } from "./components/FolderDialog";
import { UploadDialog } from "./components/UploadDialog";
import { DocumentDialog } from "./components/DocumentDialog";
import {
  Expiry,
  FileMark,
  FolderOptions,
  LoadState,
  folderPath,
} from "./components/common";
import { bytes, dateLabel, tr } from "./i18n";
import type { BatchAction, Document, Folder, Kind, Sort, View } from "./types";
import "./styles.css";
const views: { id: View; icon: IconName }[] = [
  { id: "all", icon: "vault" },
  { id: "recent", icon: "clock" },
  { id: "favorites", icon: "star" },
  { id: "unfiled", icon: "folder" },
  { id: "expiring", icon: "calendar" },
  { id: "trash", icon: "trash" },
];
function locationState() {
  const q = new URLSearchParams(location.search);
  return {
    view: (views.find((v) => v.id === q.get("view"))?.id ?? "all") as View,
    folder: q.get("folder"),
    document: q.get("document"),
  };
}
export function Page() {
  const initial = locationState();
  const [view, setView] = useState<View>(initial.view),
    [folder, setFolder] = useState<string | null>(initial.folder),
    [document, setDocument] = useState<string | null>(initial.document),
    [mobile, setMobile] = useState(false),
    [search, setSearch] = useState(""),
    [query, setQuery] = useState(""),
    [kind, setKind] = useState<Kind>("all"),
    [filters, setFilters] = useState(false),
    [tag, setTag] = useState(""),
    [sort, setSort] = useState<Sort>("updated"),
    [offset, setOffset] = useState(0),
    [revision, setRevision] = useState(0),
    [selected, setSelected] = useState<Document[]>([]),
    [upload, setUpload] = useState<{
      files: File[];
      document?: Document;
    } | null>(null),
    [folderEditor, setFolderEditor] = useState<{ folder?: Folder } | null>(
      null,
    ),
    [moving, setMoving] = useState<Document[] | null>(null),
    [destination, setDestination] = useState(""),
    [notice, setNotice] = useState(""),
    [drag, setDrag] = useState(false);
  const overview = useApiResource(vaultApi.overview, [revision], {
    keepPrevious: true,
  });
  const results = useApiResource(
    (signal) => {
      const params = new URLSearchParams({
        view,
        q: query,
        kind,
        tag,
        sort,
        offset: String(offset),
        limit: "40",
      });
      if (folder) params.set("folder_id", folder);
      return vaultApi.search(params, signal);
    },
    [view, folder, query, kind, tag, sort, offset, revision],
  );
  const action = useApiAction(),
    dirty = useRef(false),
    busy = useRef(false),
    pageBusy = useRef(false),
    searchRef = useRef<HTMLInputElement>(null),
    heading = useRef<HTMLHeadingElement>(null);
  pageBusy.current = action.busy;
  const onDirty = useCallback((value: boolean) => {
      dirty.current = value;
    }, []),
    onBusy = useCallback((value: boolean) => {
      busy.current = value;
    }, []);
  const permit = useCallback(() => {
    if (busy.current || pageBusy.current) {
      window.alert(tr("busy_leave"));
      return false;
    }
    return !dirty.current || window.confirm(tr("unsaved"));
  }, []);
  useNavigationGuard(permit);
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search);
      setOffset(0);
      setSelected([]);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    const unload = (e: BeforeUnloadEvent) => {
      if (dirty.current || busy.current || pageBusy.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", unload);
    return () => window.removeEventListener("beforeunload", unload);
  }, []);
  useEffect(
    () =>
      onHistoryNavigation(() => {
        const next = locationState();
        setView(next.view);
        setFolder(next.folder);
        setDocument(next.document);
        setSelected([]);
        setMobile(false);
        setFolderEditor(null);
        setUpload(null);
        dirty.current = false;
      }),
    [],
  );
  useEffect(() => {
    window.document.title = `${tr("app")} · LifeOS`;
  }, []);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [view, folder]);
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !documentIsEditing()
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  function documentIsEditing() {
    const active = window.document.activeElement;
    return (
      !!window.document.querySelector("dialog[open]") ||
      (active instanceof HTMLElement &&
        (active.matches("input,textarea,select") || active.isContentEditable))
    );
  }
  function refresh() {
    setOffset(0);
    setRevision((v) => v + 1);
    setSelected([]);
  }
  function route(
    nextView: View,
    nextFolder: string | null,
    nextDocument: string | null = null,
  ) {
    const params = new URLSearchParams();
    if (nextView !== "all") params.set("view", nextView);
    if (nextFolder) params.set("folder", nextFolder);
    if (nextDocument) params.set("document", nextDocument);
    return `/vault${params.size ? `?${params}` : ""}`;
  }
  function choose(next: View, id: string | null = null) {
    if (navigateLocation(route(next, id))) {
      setView(next);
      setFolder(id);
      setDocument(null);
      setSearch("");
      setTag("");
      setKind("all");
      setOffset(0);
      setSelected([]);
      setMobile(false);
      setNotice("");
    }
  }
  function openDocument(id: string) {
    if (navigateLocation(route(view, folder, id))) setDocument(id);
  }
  function closeDocument() {
    if (navigateLocation(route(view, folder))) {
      setDocument(null);
      dirty.current = false;
    }
  }
  function reset() {
    setSearch("");
    setQuery("");
    setKind("all");
    setTag("");
    setOffset(0);
  }
  function select(doc: Document) {
    setSelected((current) =>
      current.some((d) => d.id === doc.id)
        ? current.filter((d) => d.id !== doc.id)
        : [...current, doc],
    );
  }
  function runBatch(
    docs: Document[],
    operation: BatchAction,
    target: string | null = null,
  ) {
    if (
      (operation === "trash" || operation === "delete") &&
      !window.confirm(
        tr(operation === "trash" ? "trash_confirm" : "delete_confirm", {
          count: docs.length,
        }),
      )
    )
      return;
    void action.run(
      () => vaultApi.batch(docs, operation, target),
      (value) => {
        setNotice(tr("batch_done", { count: value.affected }));
        setMoving(null);
        refresh();
      },
    );
  }
  const data = overview.data,
    items = results.data?.items ?? [],
    currentFolder = data?.folders.find((f) => f.id === folder),
    layout = data?.preferences.view ?? "list";
  const title = currentFolder?.name ?? tr(view),
    count = (id: View) =>
      data
        ? (
            {
              all: data.documents,
              favorites: data.favorites,
              unfiled: data.unfiled,
              expiring: data.expiring,
              trash: data.trash,
            } as Partial<Record<View, number>>
          )[id]
        : undefined;
  function folderLinks(
    parent: string | null = null,
    depth = 0,
  ): React.ReactNode {
    return data?.folders
      .filter((f) => f.parent_id === parent)
      .map((f) => (
        <div key={f.id}>
          <button
            className={`application-nav-item ${folder === f.id ? "is-active" : ""}`}
            style={{ paddingInlineStart: 12 + depth * 14 }}
            aria-current={folder === f.id ? "page" : undefined}
            title={folderPath(data.folders, f.id)}
            onClick={() => choose("all", f.id)}
          >
            <Icon name="folder" />
            <span className="vault-nav-label">{f.name}</span>
            <span className="vault-nav-count">{f.count || ""}</span>
          </button>
          {depth < 7 && folderLinks(f.id, depth + 1)}
        </div>
      ));
  }
  return (
    <div className="ui-scope vault-shell">
      <ApplicationSidebar
        name={tr("app")}
        icon="vault"
        label={tr("navigation")}
        mainId="vault-main"
        open={mobile}
        onOpenChange={setMobile}
        footer={
          <ApplicationFooter
            documentation="vault"
            beforeSessionChange={permit}
          />
        }
      >
        <nav aria-label={tr("app")}>
          {views.map(({ id, icon }) => (
            <button
              key={id}
              className={`application-nav-item ${view === id && !folder ? "is-active" : ""}`}
              aria-current={view === id && !folder ? "page" : undefined}
              onClick={() => choose(id)}
            >
              <Icon name={icon} />
              <span className="vault-nav-label">{tr(id)}</span>
              {!!count(id) && (
                <span className="vault-nav-count">{count(id)}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="vault-nav-section">
          <span>{tr("folders")}</span>
          <button
            className="icon-button"
            aria-label={tr("new_folder")}
            onClick={() => {
              setMobile(false);
              setFolderEditor({});
            }}
          >
            <Icon name="plus" size={16} />
          </button>
        </div>
        <nav aria-label={tr("folders")}>{folderLinks()}</nav>
        <a
          className="application-nav-item"
          href="/settings?application=vault"
          onClick={(event) => {
            if (
              event.button ||
              event.metaKey ||
              event.ctrlKey ||
              event.shiftKey ||
              event.altKey
            )
              return;
            event.preventDefault();
            navigateLocation("/settings?application=vault");
          }}
        >
          <Icon name="settings" />
          {common("settings")}
        </a>
      </ApplicationSidebar>
      <main id="vault-main" className="vault-main" tabIndex={-1}>
        <ApplicationTopbar
          name={tr("app")}
          current={title}
          mainId="vault-main"
          open={mobile}
          onOpenChange={setMobile}
        />
        <div
          className={`vault-content ${drag ? "is-dropping" : ""}`}
          onDragOver={(e) => {
            if (
              e.dataTransfer.types.includes("Files") &&
              !upload &&
              !document
            ) {
              e.preventDefault();
              setDrag(true);
            }
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node))
              setDrag(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            if (!upload && !document) {
              const files = Array.from(e.dataTransfer.files);
              if (files.length) setUpload({ files });
            }
          }}
        >
          {drag && (
            <div className="vault-drag-overlay">
              <Icon name="upload" size={48} />
              <strong>{tr("drop_title")}</strong>
            </div>
          )}
          <header className="vault-page-heading">
            <div>
              <p className="eyebrow">{tr("eyebrow")}</p>
              <h1 ref={heading} tabIndex={-1}>
                {title}
              </h1>
              <p className={`muted ${view === "all" ? "vault-intro" : ""}`}>
                {view === "trash"
                  ? tr("trash_hint")
                  : view === "expiring"
                    ? tr("expiring_hint")
                    : view === "recent"
                      ? tr("recent_hint")
                      : tr("subtitle")}
              </p>
            </div>
            <button
              className="primary-button vault-add"
              onClick={() => setUpload({ files: [] })}
            >
              <Icon name="plus" />
              {tr("upload")}
            </button>
          </header>
          {data && (
            <div className="vault-summary">
              <span className="vault-private" title={tr("private_hint")}>
                <Icon name="vault" />
                <strong>{tr("private")}</strong>
              </span>
              <span>{tr("result_count", { count: data.documents })}</span>
              <div className="vault-storage">
                <span>
                  {tr("storage_usage", {
                    used: bytes(data.used_bytes),
                    total: bytes(data.quota_bytes),
                  })}
                </span>
                <meter
                  aria-label={tr("storage")}
                  min={0}
                  max={data.quota_bytes}
                  value={data.used_bytes}
                />
              </div>
            </div>
          )}
          <div className="vault-toolbar">
            <div className="vault-search">
              <Icon name="search" />
              <input
                ref={searchRef}
                aria-label={tr("search")}
                placeholder={tr("search_placeholder")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search ? (
                <button
                  className="icon-button"
                  aria-label={tr("clear_search")}
                  onClick={() => setSearch("")}
                >
                  <Icon name="x" size={16} />
                </button>
              ) : (
                <kbd aria-hidden="true">/</kbd>
              )}
            </div>
            <div className={`vault-filter-row ${filters ? "is-expanded" : ""}`}>
              <button
                type="button"
                className="secondary-button vault-filter-toggle"
                aria-expanded={filters}
                onClick={() => setFilters(!filters)}
              >
                <Icon name="settings" />
                {tr("filters")}
                {(kind !== "all" || tag) && (
                  <span>
                    {" "}
                    · {[kind !== "all", !!tag].filter(Boolean).length}
                  </span>
                )}
              </button>
              <select
                aria-label={tr("filter_type")}
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value as Kind);
                  setOffset(0);
                  setSelected([]);
                }}
              >
                <option value="all">{tr("all_types")}</option>
                {(["pdf", "image", "office", "text"] as const).map((k) => (
                  <option key={k} value={k}>
                    {tr(k)}
                  </option>
                ))}
              </select>
              <select
                aria-label={tr("filter_tag")}
                value={tag}
                onChange={(e) => {
                  setTag(e.target.value);
                  setOffset(0);
                  setSelected([]);
                }}
              >
                <option value="">{tr("all_tags")}</option>
                {data?.tags.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <select
                aria-label={tr("sort")}
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value as Sort);
                  setOffset(0);
                  setSelected([]);
                }}
              >
                {(
                  ["updated", "created", "name", "size", "expiry"] as const
                ).map((s) => (
                  <option key={s} value={s}>
                    {tr(`sort_${s}`)}
                  </option>
                ))}
              </select>
              <div className="vault-view-switch" aria-label={tr("details")}>
                {(["list", "grid"] as const).map((v) => (
                  <button
                    key={v}
                    className="icon-button"
                    aria-label={tr(`${v}_view`)}
                    aria-pressed={layout === v}
                    disabled={action.busy}
                    onClick={() =>
                      void action.run(
                        () => vaultApi.preferences(v),
                        () => overview.reload(),
                      )
                    }
                  >
                    <Icon name={v} />
                  </button>
                ))}
              </div>
            </div>
          </div>
          <ErrorMessage message={action.error} />
          {notice && (
            <p className="vault-notice" role="status">
              {notice}
            </p>
          )}
          {data && currentFolder && (
            <div className="vault-folder-heading">
              <span>
                <Icon name="folder" />
                {folderPath(data.folders, folder)}
              </span>
              <div>
                <button
                  className="icon-button"
                  aria-label={tr("edit_folder")}
                  onClick={() => setFolderEditor({ folder: currentFolder })}
                >
                  <Icon name="edit" />
                </button>
                <button
                  className="icon-button"
                  disabled={action.busy}
                  aria-label={tr("delete_folder")}
                  onClick={() => {
                    if (window.confirm(tr("folder_delete_confirm")))
                      void action.run(
                        () => vaultApi.deleteFolder(currentFolder),
                        () => {
                          setNotice(tr("folder_deleted"));
                          pageBusy.current = false;
                          choose("all", currentFolder.parent_id);
                          refresh();
                        },
                      );
                  }}
                >
                  <Icon name="trash" />
                </button>
              </div>
            </div>
          )}
          {data &&
            view === "all" &&
            !query &&
            !tag &&
            kind === "all" &&
            data.folders.some((f) => f.parent_id === folder) && (
              <div className="vault-folder-grid">
                {data.folders
                  .filter((f) => f.parent_id === folder)
                  .map((f) => (
                    <button key={f.id} onClick={() => choose("all", f.id)}>
                      <Icon name="folder" size={22} />
                      <span>
                        <strong>{f.name}</strong>
                        <small>{tr("result_count", { count: f.count })}</small>
                      </span>
                      <Icon name="chevron" size={16} />
                    </button>
                  ))}
              </div>
            )}
          {selected.length > 0 && (
            <div
              className="vault-bulk"
              role="region"
              aria-label={tr("selected_count", { count: selected.length })}
            >
              <strong>
                {tr("selected_count", { count: selected.length })}
              </strong>
              <div>
                {view === "trash" ? (
                  <>
                    <button
                      className="secondary-button"
                      disabled={action.busy}
                      onClick={() => runBatch(selected, "restore")}
                    >
                      <Icon name="restore" />
                      {tr("restore")}
                    </button>
                    <button
                      className="danger-button"
                      disabled={action.busy}
                      onClick={() => runBatch(selected, "delete")}
                    >
                      <Icon name="trash" />
                      {tr("delete")}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      className="secondary-button"
                      disabled={action.busy}
                      onClick={() => {
                        setMoving(selected);
                        setDestination(folder ?? "");
                      }}
                    >
                      <Icon name="folder" />
                      {tr("move")}
                    </button>
                    <button
                      className="icon-button"
                      disabled={action.busy}
                      aria-label={tr("favorite")}
                      onClick={() => runBatch(selected, "favorite")}
                    >
                      <Icon name="star" />
                    </button>
                    <button
                      className="icon-button"
                      disabled={action.busy}
                      aria-label={tr("trash_action")}
                      onClick={() => runBatch(selected, "trash")}
                    >
                      <Icon name="trash" />
                    </button>
                  </>
                )}
                <button
                  className="icon-button"
                  aria-label={tr("clear_selection")}
                  onClick={() => setSelected([])}
                >
                  <Icon name="x" />
                </button>
              </div>
            </div>
          )}
          {(overview.loading && !data) || results.loading ? (
            <LoadState error="" onRetry={refresh} />
          ) : overview.error || results.error ? (
            <LoadState
              error={overview.error || results.error}
              onRetry={refresh}
            />
          ) : items.length === 0 ? (
            <div className="vault-empty">
              <ApplicationMark icon="vault" size={72} />
              <h2>
                {tr(
                  query || tag || kind !== "all"
                    ? "no_results"
                    : view === "trash"
                      ? "empty_trash"
                      : !data?.documents
                        ? "no_documents"
                        : "empty_view",
                )}
              </h2>
              <p>
                {tr(
                  query || tag || kind !== "all"
                    ? "no_results_hint"
                    : view === "trash"
                      ? "trash_hint"
                      : !data?.documents
                        ? "no_documents_hint"
                        : "empty_view_hint",
                )}
              </p>
              {query || tag || kind !== "all" ? (
                <button className="secondary-button" onClick={reset}>
                  {tr("clear_filters")}
                </button>
              ) : (
                view !== "trash" && (
                  <button
                    className="primary-button"
                    onClick={() => setUpload({ files: [] })}
                  >
                    <Icon name="upload" />
                    {tr("upload")}
                  </button>
                )
              )}
              <small>{tr("formats")}</small>
            </div>
          ) : (
            <>
              <div className="vault-results-heading">
                <label className="vault-checkbox">
                  <input
                    type="checkbox"
                    aria-label={tr("select_all")}
                    checked={items.every((d) =>
                      selected.some((s) => s.id === d.id),
                    )}
                    onChange={(e) => setSelected(e.target.checked ? items : [])}
                  />
                  <span>
                    {tr("result_count", { count: results.data?.total })}
                  </span>
                </label>
                <span className="vault-search-hint">{tr("search_hint")}</span>
              </div>
              <div
                className={`vault-documents is-${layout}`}
                aria-label={tr("all")}
              >
                {items.map((doc) => (
                  <article
                    key={doc.id}
                    className={`vault-document ${selected.some((s) => s.id === doc.id) ? "is-selected" : ""}`}
                  >
                    <label className="vault-select">
                      <input
                        type="checkbox"
                        aria-label={tr("select_doc", { title: doc.title })}
                        checked={selected.some((s) => s.id === doc.id)}
                        onChange={() => select(doc)}
                      />
                    </label>
                    <button
                      className="vault-document-open"
                      onClick={() => openDocument(doc.id)}
                    >
                      <FileMark revision={doc.current} />
                      <span className="vault-document-name">
                        <strong>{doc.title}</strong>
                        <span>
                          {data && folderPath(data.folders, doc.folder_id)}
                          <span aria-hidden="true"> · </span>
                          {doc.current.filename
                            .split(".")
                            .at(-1)
                            ?.toUpperCase()}
                        </span>
                      </span>
                    </button>
                    <div className="vault-document-tags">
                      {doc.tags.slice(0, 2).map((t) => (
                        <span className="vault-tag" key={t}>
                          {t}
                        </span>
                      ))}
                      {doc.tags.length > 2 && (
                        <span className="muted">+{doc.tags.length - 2}</span>
                      )}
                      <Expiry document={doc} />
                    </div>
                    <span className="vault-document-size">
                      {bytes(doc.current.size)}
                    </span>
                    <time
                      className="vault-document-date"
                      dateTime={doc.updated_at}
                    >
                      {dateLabel(doc.updated_at)}
                    </time>
                    <div className="vault-document-controls">
                      {view !== "trash" && (
                        <button
                          className={`icon-button ${doc.favorite ? "is-favorite" : ""}`}
                          aria-label={`${tr(doc.favorite ? "unfavorite" : "favorite")} · ${doc.title}`}
                          aria-pressed={doc.favorite}
                          disabled={action.busy}
                          onClick={() =>
                            runBatch(
                              [doc],
                              doc.favorite ? "unfavorite" : "favorite",
                            )
                          }
                        >
                          <Icon name="star" />
                        </button>
                      )}
                      <a
                        className="icon-button"
                        href={contentUrl(doc.id)}
                        download
                        aria-label={`${tr("download")} · ${doc.title}`}
                      >
                        <Icon name="download" />
                      </a>
                    </div>
                  </article>
                ))}
              </div>
              <nav className="vault-pagination" aria-label={tr("all")}>
                <span>
                  {tr("pagination", {
                    start: offset + 1,
                    end: offset + items.length,
                    total: results.data?.total,
                  })}
                </span>
                <div>
                  <button
                    className="secondary-button"
                    disabled={offset === 0}
                    onClick={() => {
                      setOffset(Math.max(0, offset - 40));
                      setSelected([]);
                    }}
                  >
                    {tr("previous")}
                  </button>
                  <button
                    className="secondary-button"
                    disabled={
                      offset + items.length >= (results.data?.total ?? 0)
                    }
                    onClick={() => {
                      setOffset(offset + 40);
                      setSelected([]);
                    }}
                  >
                    {tr("next")}
                  </button>
                </div>
              </nav>
            </>
          )}
        </div>
      </main>
      {folderEditor && data && (
        <FolderDialog
          folder={folderEditor.folder}
          folders={data.folders}
          parentId={folder}
          onClose={() => setFolderEditor(null)}
          onSaved={() => {
            setFolderEditor(null);
            setNotice(tr("folder_saved"));
            refresh();
          }}
          onDirty={onDirty}
          onBusy={onBusy}
        />
      )}
      {upload && data && (
        <UploadDialog
          key={upload.document?.id ?? "new"}
          files={upload.files}
          document={upload.document}
          folders={data.folders}
          folderId={folder}
          onClose={() => setUpload(null)}
          onUploaded={refresh}
          onDirty={onDirty}
          onBusy={onBusy}
        />
      )}
      {document && data && !upload && (
        <DocumentDialog
          id={document}
          folders={data.folders}
          onClose={closeDocument}
          onSaved={refresh}
          onReplace={(doc) => setUpload({ files: [], document: doc })}
          onDirty={onDirty}
          onBusy={onBusy}
        />
      )}
      {moving && data && (
        <Dialog
          title={tr("move_title")}
          onClose={() => {
            if (!action.busy) setMoving(null);
          }}
        >
          <div className="vault-form">
            <label>
              {tr("move_destination")}
              <select
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
              >
                <FolderOptions folders={data.folders} />
              </select>
            </label>
            <ErrorMessage message={action.error} />
            <footer className="vault-form-actions">
              <button
                className="secondary-button"
                disabled={action.busy}
                onClick={() => setMoving(null)}
              >
                {tr("cancel")}
              </button>
              <button
                className="primary-button"
                disabled={action.busy}
                onClick={() => runBatch(moving, "move", destination || null)}
              >
                {tr("move_confirm")}
              </button>
            </footer>
          </div>
        </Dialog>
      )}
    </div>
  );
}
