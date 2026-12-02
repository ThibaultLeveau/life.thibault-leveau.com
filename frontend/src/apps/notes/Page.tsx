import { useCallback, useEffect, useRef, useState } from "react";
import { ApplicationFooter } from "../../platform/auth/ApplicationFooter";
import { useSession } from "../../platform/auth/SessionProvider";
import {
  navigateLocation,
  onHistoryNavigation,
  useNavigationGuard,
} from "../../platform/navigation";
import {
  ApplicationSidebar,
  ApplicationTopbar,
} from "../../shared/ui/ApplicationNavigation";
import { Dialog, ErrorMessage } from "../../shared/ui/Dialog";
import { Icon } from "../../shared/ui/Icon";
import { notesApi } from "./api";
import { tr } from "./i18n";
import {
  asSummary,
  defaultFields,
  fieldsOf,
  type NotePage,
  type NotesState,
  type Template,
} from "./types";
import { NoteScreen } from "./components/NoteScreen";
import { Library, PageTree, SearchDialog } from "./components/Library";
import { ImportDialog } from "./components/PageDialogs";
import "./styles.css";

const views = ["home", "favorites", "templates", "archive"] as const;
type View = (typeof views)[number];
function readLocation() {
  const params = new URLSearchParams(location.search);
  const view = params.get("view");
  return {
    page: /^[0-9a-f-]{36}$/.test(params.get("page") ?? "")
      ? params.get("page")
      : null,
    view: views.includes(view as View) ? (view as View) : ("home" as View),
  };
}
export function Page() {
  const { session } = useSession();
  const [route, setRoute] = useState(readLocation),
    [state, setState] = useState<NotesState | null>(null);
  const [mobile, setMobile] = useState(false),
    [search, setSearch] = useState(false),
    [importing, setImporting] = useState(false),
    [shortcuts, setShortcuts] = useState(false);
  const [error, setError] = useState(""),
    [creating, setCreating] = useState(false);
  const dirty = useRef(false),
    busy = useRef(false),
    pending = useRef(false),
    alive = useRef(true);
  const flush = useRef<(() => Promise<NotePage | null>) | null>(null),
    request = useRef<AbortController | null>(null);
  const heading = useRef<HTMLDivElement>(null);
  const markDirty = useCallback((v: boolean) => {
    dirty.current = v;
  }, []);
  const markBusy = useCallback((v: boolean) => {
    busy.current = v;
  }, []);
  const registerFlush = useCallback(
    (value: (() => Promise<NotePage | null>) | null) => {
      flush.current = value;
    },
    [],
  );
  const permit = useCallback(() => {
    if (busy.current || pending.current) {
      window.alert(tr("busy_leave"));
      return false;
    }
    return !dirty.current || window.confirm(tr("leave"));
  }, []);
  useNavigationGuard(permit);
  const refresh = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const result = await notesApi.state(controller.signal);
      if (!controller.signal.aborted && alive.current) {
        setState((previous) =>
          !previous || result.version >= previous.version ? result : previous,
        );
        setError("");
      }
    } catch (e) {
      if (
        !controller.signal.aborted &&
        alive.current &&
        (e as Error).name !== "AbortError"
      )
        setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    alive.current = true;
    void refresh();
    return () => {
      alive.current = false;
      request.current?.abort();
    };
  }, [refresh]);
  useEffect(
    () =>
      onHistoryNavigation(() => {
        setRoute(readLocation());
        setMobile(false);
      }),
    [],
  );
  useEffect(() => {
    const unload = (e: BeforeUnloadEvent) => {
      if (dirty.current || busy.current || pending.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const changed = () => {
      void refresh();
    };
    window.addEventListener("beforeunload", unload);
    window.addEventListener("life-data-changed", changed);
    return () => {
      window.removeEventListener("beforeunload", unload);
      window.removeEventListener("life-data-changed", changed);
    };
  }, [refresh]);
  const selected = state?.pages.find((p) => p.id === route.page);
  useEffect(() => {
    document.title = `${selected?.title || tr(route.page ? "untitled" : route.view)} · Notes · LifeOS`;
  }, [selected?.title, route, session.locale]);
  const saved = useCallback((page: NotePage) => {
    setState((previous) => {
      if (!previous) return previous;
      const exists = previous.pages.some((p) => p.id === page.id);
      return {
        ...previous,
        version: Math.max(previous.version, page.workspace_version),
        pages: exists
          ? previous.pages.map((p) => (p.id === page.id ? asSummary(page) : p))
          : [...previous.pages, asSummary(page)],
      };
    });
  }, []);
  async function go(url: string) {
    if (pending.current) return;
    if (flush.current && !(await flush.current())) return;
    if (navigateLocation(url)) {
      setRoute(readLocation());
      setMobile(false);
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }
  function open(id: string) {
    void go(`/notes?page=${id}`);
  }
  function choose(view: View) {
    void go(view === "home" ? "/notes" : `/notes?view=${view}`);
  }
  function created(page: NotePage) {
    saved(page);
    void refresh();
    open(page.id);
  }
  async function create(parent: string | null = null, template?: Template) {
    if (pending.current || !state) return;
    if (flush.current && !(await flush.current())) return;
    pending.current = true;
    setCreating(true);
    setError("");
    let result: NotePage | null = null;
    try {
      result = await notesApi.create(
        {
          ...defaultFields(),
          font: state.preferences.font,
          full_width: state.preferences.full_width,
          ...(template
            ? {
                title: template.title,
                icon: template.icon,
                content: template.content,
              }
            : {}),
        },
        parent,
      );
    } catch (e) {
      if (alive.current && (e as Error).name !== "AbortError")
        setError((e as Error).message);
    } finally {
      pending.current = false;
      if (alive.current) setCreating(false);
    }
    if (result && alive.current) created(result);
  }
  async function useTemplate(id: string) {
    if (pending.current) return;
    if (flush.current && !(await flush.current())) return;
    pending.current = true;
    setCreating(true);
    setError("");
    let result: NotePage | null = null;
    try {
      const page = await notesApi.page(id);
      const current = await notesApi.state();
      result = await notesApi.duplicate(page, current.version, false);
      result = await notesApi.save(result.id, result.version, {
        ...fieldsOf(result),
        title: page.title,
      });
    } catch (e) {
      if (alive.current && (e as Error).name !== "AbortError")
        setError((e as Error).message);
    } finally {
      pending.current = false;
      if (alive.current) setCreating(false);
    }
    if (result && alive.current) created(result);
  }
  const commands = useRef({ create, setSearch });
  commands.current = { create, setSearch };
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      if (event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (!document.querySelector("dialog[open]")) setSearch(true);
      }
      if (event.shiftKey && event.key.toLowerCase() === "n") {
        event.preventDefault();
        if (!document.querySelector("dialog[open]"))
          void commands.current.create();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <div className="ui-scope notes-shell">
      <ApplicationSidebar
        name={tr("app")}
        icon="notebook"
        label={tr("navigation")}
        mainId="notes-main"
        open={mobile}
        onOpenChange={setMobile}
        footer={
          <ApplicationFooter
            documentation="notes"
            beforeSessionChange={permit}
          />
        }
      >
        <nav aria-label={tr("app")}>
          <button
            className="application-nav-item"
            onClick={() => setSearch(true)}
          >
            <Icon name="search" />
            <span>{tr("search")}</span>
            <kbd className="notes-nav-shortcut">⌘ K</kbd>
          </button>
          <button
            className={`application-nav-item ${!route.page && route.view === "home" ? "is-active" : ""}`}
            aria-current={
              !route.page && route.view === "home" ? "page" : undefined
            }
            onClick={() => choose("home")}
          >
            <Icon name="book" />
            {tr("home")}
          </button>
          <button
            className={`application-nav-item ${!route.page && route.view === "favorites" ? "is-active" : ""}`}
            onClick={() => choose("favorites")}
          >
            <Icon name="flag" />
            {tr("favorites")}
          </button>
          <button
            className={`application-nav-item ${!route.page && route.view === "templates" ? "is-active" : ""}`}
            onClick={() => choose("templates")}
          >
            <Icon name="copy" />
            {tr("templates")}
          </button>
        </nav>
        <div className="notes-tree-heading">
          <span>{tr("pages")}</span>
          <button
            type="button"
            className="icon-button"
            aria-label={tr("new_page")}
            disabled={creating || !state}
            onClick={() => void create()}
          >
            <Icon name="plus" size={16} />
          </button>
        </div>
        {state && (
          <PageTree
            pages={state.pages}
            selected={route.page}
            sort={state.preferences.sort}
            onOpen={open}
            onCreate={(id) => void create(id)}
          />
        )}
        <nav className="notes-secondary-navigation">
          <button
            className={`application-nav-item ${!route.page && route.view === "archive" ? "is-active" : ""}`}
            onClick={() => choose("archive")}
          >
            <Icon name="archive" />
            {tr("archive")}
          </button>
          <button
            className="application-nav-item"
            onClick={() => void go("/settings?application=notes")}
          >
            <Icon name="settings" />
            {tr("settings")}
          </button>
          <button
            className="application-nav-item"
            onClick={() => setShortcuts(true)}
          >
            <Icon name="info" />
            {tr("shortcuts")}
          </button>
        </nav>
      </ApplicationSidebar>
      <main className="notes-main" id="notes-main" tabIndex={-1}>
        <ApplicationTopbar
          name={tr("app")}
          current={
            route.page ? selected?.title || tr("untitled") : tr(route.view)
          }
          mainId="notes-main"
          open={mobile}
          onOpenChange={setMobile}
        />
        {error && (
          <div className="notes-load-state">
            <ErrorMessage message={error} />
            <button className="secondary-button" onClick={() => void refresh()}>
              {tr("retry")}
            </button>
          </div>
        )}
        {!state && !error && (
          <div className="notes-load-state" role="status">
            {tr("loading")}
          </div>
        )}
        {state && (
          <div ref={heading}>
            {route.page ? (
              <NoteScreen
                key={route.page}
                id={route.page}
                navigationBusy={creating}
                state={state}
                onSaved={saved}
                onReload={() => void refresh()}
                onOpen={open}
                onCreated={created}
                onCreateChild={(id) => void create(id)}
                onDirty={markDirty}
                onBusy={markBusy}
                onFlush={registerFlush}
              />
            ) : (
              <Library
                key={route.view}
                state={state}
                view={route.view}
                onOpen={open}
                onCreate={() => void create()}
                onImport={() => setImporting(true)}
                onTemplates={() => choose("templates")}
                onTemplate={(t) => void create(null, t)}
                onCustomTemplate={(id) => void useTemplate(id)}
                busy={creating}
              />
            )}
          </div>
        )}
      </main>
      {search && (
        <SearchDialog onOpen={open} onClose={() => setSearch(false)} />
      )}
      {importing && (
        <ImportDialog
          onBusy={markBusy}
          onCreated={created}
          onClose={() => setImporting(false)}
        />
      )}
      {shortcuts && (
        <Dialog title={tr("shortcuts")} onClose={() => setShortcuts(false)}>
          <div className="notes-dialog-body">
            <dl className="notes-shortcuts">
              <dt>⌘ / Ctrl + K</dt>
              <dd>{tr("shortcut_search")}</dd>
              <dt>⌘ / Ctrl + S</dt>
              <dd>{tr("shortcut_save")}</dd>
              <dt>⌘ / Ctrl + Shift + N</dt>
              <dd>{tr("shortcut_new")}</dd>
              <dt>/</dt>
              <dd>{tr("shortcut_slash")}</dd>
              <dt>⌘ / Ctrl + B / I / U</dt>
              <dd>
                {tr("bold")} / {tr("italic")} / {tr("underline")}
              </dd>
            </dl>
            <p className="muted">{tr("shortcut_markdown")}</p>
          </div>
        </Dialog>
      )}
    </div>
  );
}
