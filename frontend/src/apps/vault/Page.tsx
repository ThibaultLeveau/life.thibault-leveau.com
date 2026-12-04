import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent,
} from "react";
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
import { ErrorMessage } from "../../shared/ui/Dialog";
import { tr as common } from "../../shared/i18n";
import { Icon, type IconName } from "../../shared/ui/Icon";
import { contentUrl, vaultApi } from "./api";
import { FolderDialog } from "./components/FolderDialog";
import { UploadDialog } from "./components/UploadDialog";
import { DocumentDialog } from "./components/DocumentDialog";
import { Expiry, FileMark, LoadState, folderPath } from "./components/common";
import { bytes, dateLabel, tr } from "./i18n";
import type { BatchAction, Document, Folder, Kind, Sort, View } from "./types";
import { ancestors, canPlaceFolder } from "./folders";
import { ExplorerEntry } from "./components/ExplorerEntry";
import {
  EntryMenu,
  type EntryAction,
  type MenuPosition,
} from "./components/EntryMenu";
import { MoveDialog, type MoveItems } from "./components/MoveDialog";
import { useExplorerSelection } from "./useExplorerSelection";
import "./styles.css";
type ExplorerView = View | "files";
type ContextItem =
  { document: Document; folder?: never } | { folder: Folder; document?: never };
const views: { id: ExplorerView; icon: IconName }[] = [
  { id: "files", icon: "folder" },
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
    view: (views.find((v) => v.id === q.get("view"))?.id ??
      "files") as ExplorerView,
    folder: q.get("folder"),
    document: q.get("document"),
  };
}
export function Page() {
  const initial = locationState();
  const [view, setView] = useState<ExplorerView>(initial.view),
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
    [selectedFolders, setSelectedFolders] = useState<Folder[]>([]),
    [upload, setUpload] = useState<{
      files: File[];
      document?: Document;
    } | null>(null),
    [folderEditor, setFolderEditor] = useState<{
      folder?: Folder;
      parent?: string | null;
    } | null>(null),
    [moving, setMoving] = useState<MoveItems | null>(null),
    [context, setContext] = useState<{
      item: ContextItem;
      position: MenuPosition;
    } | null>(null),
    [expanded, setExpanded] = useState<Set<string>>(new Set()),
    [dropTarget, setDropTarget] = useState<string | null>(null),
    [notice, setNotice] = useState(""),
    [drag, setDrag] = useState(false);
  const overview = useApiResource(vaultApi.overview, [revision], {
    keepPrevious: true,
  });
  const results = useApiResource(
    (signal) => {
      const params = new URLSearchParams({
        view: view === "files" ? (folder || query ? "all" : "unfiled") : view,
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
    dragging = useRef<MoveItems | null>(null),
    searchRef = useRef<HTMLInputElement>(null),
    heading = useRef<HTMLHeadingElement>(null),
    selectionSurface = useRef<HTMLDivElement>(null);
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
      clearSelection();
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
        clearSelection();
        setMobile(false);
        setMoving(null);
        setContext(null);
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
    clearSelection();
  }
  function route(
    nextView: ExplorerView,
    nextFolder: string | null,
    nextDocument: string | null = null,
  ) {
    const params = new URLSearchParams();
    if (nextView !== "files") params.set("view", nextView);
    if (nextFolder) params.set("folder", nextFolder);
    if (nextDocument) params.set("document", nextDocument);
    return `/vault${params.size ? `?${params}` : ""}`;
  }
  function choose(next: ExplorerView, id: string | null = null) {
    if (navigateLocation(route(next, id))) {
      setView(next);
      setFolder(id);
      setDocument(null);
      setSearch("");
      setQuery("");
      setContext(null);
      setTag("");
      setKind("all");
      setOffset(0);
      clearSelection();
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
    clearSelection();
    setSearch("");
    setQuery("");
    setKind("all");
    setTag("");
    setOffset(0);
  }
  function clearSelection() {
    setSelected([]);
    setSelectedFolders([]);
  }
  function selectFolder(folder: Folder) {
    setSelectedFolders((current) =>
      current.some((row) => row.id === folder.id)
        ? current.filter((row) => row.id !== folder.id)
        : [...current, folder],
    );
  }
  function selectionFor(item: ContextItem): MoveItems {
    if (item.folder)
      return selectedFolders.some((row) => row.id === item.folder.id)
        ? { documents: selected, folders: selectedFolders }
        : { folder: item.folder };
    return selected.some((row) => row.id === item.document.id)
      ? { documents: selected, folders: selectedFolders }
      : { documents: [item.document] };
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
    count = (id: ExplorerView) =>
      data
        ? (
            {
              files: data.unfiled,
              all: data.documents,
              favorites: data.favorites,
              unfiled: data.unfiled,
              expiring: data.expiring,
              trash: data.trash,
            } as Partial<Record<ExplorerView, number>>
          )[id]
        : undefined;
  const folderMode = !!folder || view === "files";
  const childFolders =
    data?.folders
      .filter((row) => row.parent_id === folder)
      .sort((a, b) => a.name.localeCompare(b.name)) ?? [];
  const visibleFolders =
    folderMode && !query && !tag && kind === "all" ? childFolders : [];
  const selectionCount = selected.length + selectedFolders.length;
  const selectedIds = new Set([
    ...selected.map((row) => `document:${row.id}`),
    ...selectedFolders.map((row) => `folder:${row.id}`),
  ]);
  const selection = useExplorerSelection(
    selectionSurface,
    action.busy ||
      results.loading ||
      !!results.error ||
      overview.loading ||
      !!overview.error ||
      !!(document || upload || moving || context || folderEditor || mobile),
    selectedIds,
    (ids) => {
      setSelected(items.filter((row) => ids.has(`document:${row.id}`)));
      setSelectedFolders(
        visibleFolders.filter((row) => ids.has(`folder:${row.id}`)),
      );
    },
  );
  const path = ancestors(data?.folders ?? [], folder);
  useEffect(() => {
    if (folder && data)
      setExpanded(
        (current) =>
          new Set([
            ...current,
            ...ancestors(data.folders, folder)
              .slice(0, -1)
              .map((row) => row.id),
          ]),
      );
  }, [folder, data?.folders]);
  function deleteFolder(target: Folder) {
    if (!window.confirm(tr("folder_delete_confirm"))) return;
    void action.run(
      () => vaultApi.deleteFolder(target),
      () => {
        pageBusy.current = false;
        if (folder === target.id) choose("files", target.parent_id);
        setNotice(tr("folder_deleted"));
        refresh();
      },
    );
  }
  function startDrag(event: DragEvent<HTMLElement>, value: MoveItems) {
    if (action.busy || view === "trash") {
      event.preventDefault();
      return;
    }
    dragging.current = value;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("application/x-life-vault", "move");
    event.currentTarget.dataset.dragging = "true";
  }
  function endDrag() {
    dragging.current = null;
    setDropTarget(null);
    window.document
      .querySelectorAll("[data-dragging]")
      .forEach((element) => element.removeAttribute("data-dragging"));
  }
  function dropProps(target: string | null) {
    const key = target ?? "root";
    function valid() {
      const value = dragging.current;
      return (
        !action.busy &&
        !!value &&
        (value.folder
          ? value.folder.parent_id !== target &&
            canPlaceFolder(data?.folders ?? [], value.folder, target)
          : (value.folders ?? []).every((row) =>
              canPlaceFolder(data?.folders ?? [], row, target),
            ) &&
            ((value.folders ?? []).some((row) => row.parent_id !== target) ||
              value.documents.some((doc) => doc.folder_id !== target)))
      );
    }
    return {
      "data-drop-target": dropTarget === key,
      onDragOver: (event: DragEvent<HTMLElement>) => {
        if (!dragging.current) return;
        event.stopPropagation();
        if (valid()) {
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
          setDropTarget(key);
        } else {
          event.dataTransfer.dropEffect = "none";
          setDropTarget(null);
        }
      },
      onDragLeave: (event: DragEvent<HTMLElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node))
          setDropTarget((current) => (current === key ? null : current));
      },
      onDrop: (event: DragEvent<HTMLElement>) => {
        if (!dragging.current) return;
        event.preventDefault();
        event.stopPropagation();
        const value = dragging.current,
          allowed = valid();
        endDrag();
        if (!allowed) return;
        if (value.folder)
          void action.run(
            () => vaultApi.folder(value.folder!.name, target, value.folder),
            () => {
              setNotice(tr("folder_moved"));
              refresh();
            },
          );
        else if (value.folders?.length)
          void action.run(
            () =>
              vaultApi.batch(
                value.documents.filter((doc) => doc.folder_id !== target),
                "move",
                target,
                value.folders,
              ),
            () => {
              setNotice(tr("move_done"));
              refresh();
            },
          );
        else
          runBatch(
            value.documents.filter((doc) => doc.folder_id !== target),
            "move",
            target,
          );
      },
    };
  }
  function folderLinks(
    parent: string | null = null,
    depth = 0,
  ): React.ReactNode {
    return data?.folders
      .filter((row) => row.parent_id === parent)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((row) => {
        const hasChildren = data.folders.some(
          (child) => child.parent_id === row.id,
        );
        const open = expanded.has(row.id);
        return (
          <div key={row.id}>
            <div
              className="vault-tree-row"
              style={{ paddingInlineStart: depth * 12 }}
              {...dropProps(row.id)}
            >
              {hasChildren ? (
                <button
                  className="icon-button vault-tree-toggle"
                  aria-label={tr(open ? "collapse_folder" : "expand_folder", {
                    name: row.name,
                  })}
                  aria-expanded={open}
                  onClick={() =>
                    setExpanded((current) => {
                      const next = new Set(current);
                      if (open) next.delete(row.id);
                      else next.add(row.id);
                      return next;
                    })
                  }
                >
                  <Icon name={open ? "down" : "chevron"} size={14} />
                </button>
              ) : (
                <span className="vault-tree-spacer" />
              )}
              <button
                className={`application-nav-item ${folder === row.id ? "is-active" : ""}`}
                aria-current={folder === row.id ? "page" : undefined}
                title={folderPath(data.folders, row.id)}
                onClick={() => choose("files", row.id)}
              >
                <Icon name="folder" />
                <span className="vault-nav-label">{row.name}</span>
                <span className="vault-nav-count">{row.count || ""}</span>
              </button>
            </div>
            {open && depth < 7 && folderLinks(row.id, depth + 1)}
          </div>
        );
      });
  }
  function contextActions(item: ContextItem): EntryAction[] {
    if (item.folder) {
      const target = item.folder;
      return [
        {
          label: tr("open_folder"),
          icon: "folder",
          run: () => choose("files", target.id),
        },
        {
          label: tr("new_folder_here"),
          icon: "plus",
          run: () => setFolderEditor({ parent: target.id }),
        },
        {
          label: tr("edit_folder"),
          icon: "edit",
          run: () => setFolderEditor({ folder: target }),
        },
        {
          label: tr("move"),
          icon: "folder",
          run: () => setMoving(selectionFor({ folder: target })),
        },
        {
          label: tr("delete_folder"),
          icon: "trash",
          danger: true,
          run: () => deleteFolder(target),
        },
      ];
    }
    const doc = item.document;
    return [
      { label: tr("preview"), icon: "file", run: () => openDocument(doc.id) },
      { label: tr("download"), icon: "download", href: contentUrl(doc.id) },
      ...(doc.deleted_at
        ? [
            {
              label: tr("restore"),
              icon: "restore" as const,
              run: () => runBatch([doc], "restore"),
            },
            {
              label: tr("delete"),
              icon: "trash" as const,
              danger: true,
              run: () => runBatch([doc], "delete"),
            },
          ]
        : [
            {
              label: tr("rename_details"),
              icon: "edit" as const,
              run: () => openDocument(doc.id),
            },
            {
              label: tr("move"),
              icon: "folder" as const,
              run: () => setMoving(selectionFor({ document: doc })),
            },
            {
              label: tr(doc.favorite ? "unfavorite" : "favorite"),
              icon: "star" as const,
              run: () =>
                runBatch([doc], doc.favorite ? "unfavorite" : "favorite"),
            },
            {
              label: tr("replace"),
              icon: "upload" as const,
              run: () => setUpload({ files: [], document: doc }),
            },
            {
              label: tr("trash_action"),
              icon: "trash" as const,
              danger: true,
              run: () => runBatch([doc], "trash"),
            },
          ]),
    ];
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
              {...(id === "files" ? dropProps(null) : {})}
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
              setFolderEditor({ parent: folder });
            }}
          >
            <Icon name="plus" size={16} />
          </button>
        </div>
        <nav aria-label={tr("folders")}>
          {folderLinks()}
          {data && !data.folders.length && (
            <p className="vault-tree-empty">{tr("no_folders")}</p>
          )}
        </nav>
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
          {folderMode && folder && data && (
            <nav
              className="vault-breadcrumbs vault-explorer-path"
              aria-label={tr("folder_location")}
            >
              {[{ id: null, name: tr("files") }, ...path].map((row) => (
                <button
                  key={row.id ?? "root"}
                  type="button"
                  aria-current={row.id === folder ? "location" : undefined}
                  {...dropProps(row.id)}
                  onClick={() => choose("files", row.id)}
                >
                  <Icon name={row.id ? "chevron" : "folder"} size={16} />
                  <span>{row.name}</span>
                </button>
              ))}
            </nav>
          )}
          <header className="vault-page-heading">
            <div>
              <p className="eyebrow">
                {tr(folderMode ? "storage_heading" : "eyebrow")}
              </p>
              <h1 ref={heading} tabIndex={-1}>
                {title}
              </h1>
              <p
                className={`muted ${folderMode || view === "all" ? "vault-intro" : ""}`}
              >
                {view === "trash"
                  ? tr("trash_hint")
                  : view === "expiring"
                    ? tr("expiring_hint")
                    : view === "recent"
                      ? tr("recent_hint")
                      : tr(folderMode ? "folder_hint" : "subtitle")}
              </p>
            </div>
            <div className="vault-heading-actions">
              {view !== "trash" && (
                <button
                  className="secondary-button"
                  onClick={() => setFolderEditor({ parent: folder })}
                >
                  <Icon name="plus" />
                  {tr("new_folder")}
                </button>
              )}
              <button
                className="primary-button vault-add"
                onClick={() => setUpload({ files: [] })}
              >
                <Icon name="plus" />
                {tr("upload_short")}
              </button>
            </div>
          </header>
          <div className="vault-toolbar">
            <div className="vault-search">
              <Icon name="search" />
              <input
                ref={searchRef}
                aria-label={tr("search")}
                placeholder={tr(
                  folder
                    ? "search_folder"
                    : view === "files" || view === "all"
                      ? "search_global"
                      : "search_view",
                )}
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
                  clearSelection();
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
                  clearSelection();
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
                  clearSelection();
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
              <span className="muted">{tr("folder_contents")}</span>
              <div>
                <button
                  className="icon-button"
                  disabled={action.busy}
                  aria-label={tr("edit_folder")}
                  onClick={() => setFolderEditor({ folder: currentFolder })}
                >
                  <Icon name="edit" />
                </button>
                <button
                  className="icon-button"
                  disabled={action.busy}
                  aria-label={tr("move_folder")}
                  onClick={() => setMoving({ folder: currentFolder })}
                >
                  <Icon name="folder" />
                </button>
                <button
                  className="icon-button"
                  disabled={action.busy}
                  aria-label={tr("delete_folder")}
                  onClick={() => deleteFolder(currentFolder)}
                >
                  <Icon name="trash" />
                </button>
              </div>
            </div>
          )}
          <div
            ref={selectionSurface}
            className={`vault-selection-surface is-${layout}`}
            onClickCapture={(event) => {
              if (selection.suppressClick.current && event.detail > 0) {
                event.preventDefault();
                event.stopPropagation();
              }
            }}
          >
            {(visibleFolders.length > 0 || items.length > 0) &&
              !results.loading && (
                <div className="vault-results-heading" data-selection-toolbar>
                  <label className="vault-checkbox">
                    <input
                      type="checkbox"
                      aria-label={tr("select_all")}
                      disabled={action.busy}
                      ref={(node) => {
                        if (node)
                          node.indeterminate =
                            selectionCount > 0 &&
                            selectionCount <
                              items.length + visibleFolders.length;
                      }}
                      checked={
                        selectionCount === items.length + visibleFolders.length
                      }
                      onChange={(event) => {
                        setSelected(event.target.checked ? items : []);
                        setSelectedFolders(
                          event.target.checked ? visibleFolders : [],
                        );
                      }}
                    />
                    <span>
                      {tr("item_count", {
                        count: items.length + visibleFolders.length,
                      })}
                    </span>
                  </label>
                  <span className="vault-search-hint">
                    {tr("selection_hint")}
                  </span>
                </div>
              )}
            {data && visibleFolders.length > 0 && (
              <section aria-label={tr("folders")}>
                <div className="vault-section-heading">
                  <h2>{tr("folders")}</h2>
                  <span>{childFolders.length}</span>
                </div>
                <div className={`vault-folder-grid is-${layout}`}>
                  {childFolders.map((row) => (
                    <ExplorerEntry
                      key={row.id}
                      name={row.name}
                      selectionId={`folder:${row.id}`}
                      className={`vault-folder-card ${selectedFolders.some((item) => item.id === row.id) ? "is-selected" : ""}`}
                      busy={action.busy}
                      onMenu={(position) =>
                        setContext({ item: { folder: row }, position })
                      }
                      onDragStart={(event) =>
                        startDrag(event, selectionFor({ folder: row }))
                      }
                      onDragEnd={endDrag}
                      dropProps={dropProps(row.id)}
                    >
                      <label className="vault-select">
                        <input
                          type="checkbox"
                          aria-label={tr("select_folder", { name: row.name })}
                          disabled={action.busy}
                          checked={selectedFolders.some(
                            (item) => item.id === row.id,
                          )}
                          onChange={() => selectFolder(row)}
                        />
                      </label>
                      <button
                        className="vault-folder-open vault-entry-open"
                        onClick={() => choose("files", row.id)}
                      >
                        <Icon name="folder" size={28} />
                        <span>
                          <strong>{row.name}</strong>
                          <small>
                            {tr("result_count", { count: row.count })}
                            {data.folders.some(
                              (child) => child.parent_id === row.id,
                            ) && ` · ${tr("subfolders")}`}
                          </small>
                        </span>
                      </button>
                    </ExplorerEntry>
                  ))}
                </div>
              </section>
            )}
            {selectionCount > 0 && (
              <div
                className="vault-bulk"
                data-selection-toolbar
                role="region"
                aria-label={tr("selected_count", { count: selectionCount })}
              >
                <strong aria-live="polite" aria-atomic="true">
                  {tr("selected_count", { count: selectionCount })}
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
                          setMoving({
                            documents: selected,
                            folders: selectedFolders,
                          });
                        }}
                      >
                        <Icon name="folder" />
                        {tr("move")}
                      </button>
                      {selectedFolders.length === 0 && (
                        <>
                          <button
                            className="secondary-button"
                            disabled={action.busy}
                            aria-label={tr(
                              selected.every((doc) => doc.favorite)
                                ? "unfavorite"
                                : "favorite",
                            )}
                            onClick={() =>
                              runBatch(
                                selected,
                                selected.every((doc) => doc.favorite)
                                  ? "unfavorite"
                                  : "favorite",
                              )
                            }
                          >
                            <Icon name="star" />
                            {tr(
                              selected.every((doc) => doc.favorite)
                                ? "unfavorite"
                                : "favorite",
                            )}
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
                    </>
                  )}
                  <button
                    className="icon-button"
                    aria-label={tr("clear_selection")}
                    onClick={clearSelection}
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
            ) : items.length === 0 &&
              folderMode &&
              childFolders.length > 0 &&
              !query &&
              !tag &&
              kind === "all" ? (
              <p className="vault-folder-only muted">{tr("no_files_here")}</p>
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
                <div
                  className={`vault-documents is-${layout}`}
                  aria-label={tr("all")}
                >
                  {items.map((doc) => (
                    <ExplorerEntry
                      key={doc.id}
                      name={doc.title}
                      selectionId={`document:${doc.id}`}
                      busy={action.busy}
                      onMenu={(position) =>
                        setContext({ item: { document: doc }, position })
                      }
                      onDragStart={
                        view !== "trash"
                          ? (event) =>
                              startDrag(event, selectionFor({ document: doc }))
                          : undefined
                      }
                      onDragEnd={endDrag}
                      className={`vault-document ${selected.some((s) => s.id === doc.id) ? "is-selected" : ""}`}
                    >
                      <label className="vault-select">
                        <input
                          type="checkbox"
                          aria-label={tr("select_doc", { title: doc.title })}
                          disabled={action.busy}
                          checked={selected.some((s) => s.id === doc.id)}
                          onChange={() => select(doc)}
                        />
                      </label>
                      <button
                        className="vault-document-open vault-entry-open"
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
                    </ExplorerEntry>
                  ))}
                </div>
                {(results.data?.total ?? 0) > 40 && (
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
                          clearSelection();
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
                          clearSelection();
                        }}
                      >
                        {tr("next")}
                      </button>
                    </div>
                  </nav>
                )}
              </>
            )}
          </div>
          {selection.box && (
            <div
              className="vault-selection-box"
              style={selection.box}
              aria-hidden="true"
            />
          )}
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
        </div>
      </main>
      {folderEditor && data && (
        <FolderDialog
          folder={folderEditor.folder}
          folders={data.folders}
          parentId={
            folderEditor.parent === undefined ? folder : folderEditor.parent
          }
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
        <MoveDialog
          items={moving}
          folders={data.folders}
          onClose={() => setMoving(null)}
          onSaved={() => {
            setMoving(null);
            setNotice(tr("move_done"));
            refresh();
          }}
          onFolderCreated={overview.reload}
          onDirty={onDirty}
          onBusy={onBusy}
        />
      )}
      {context && (
        <EntryMenu
          title={
            context.item.folder
              ? context.item.folder.name
              : context.item.document.title
          }
          position={context.position}
          actions={contextActions(context.item)}
          onClose={() => setContext(null)}
        />
      )}
    </div>
  );
}
