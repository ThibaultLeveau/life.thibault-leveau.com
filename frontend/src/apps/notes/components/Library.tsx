import { useEffect, useRef, useState } from "react";
import { Dialog, ErrorMessage } from "../../../shared/ui/Dialog";
import { Icon } from "../../../shared/ui/Icon";
import { useApiResource } from "../../../platform/useApiResource";
import { notesApi } from "../api";
import { dateLabel, tr } from "../i18n";
import type { NotesState, PageSummary, Template } from "../types";

export function PageTree({
  pages,
  selected,
  sort,
  onOpen,
  onCreate,
}: {
  pages: PageSummary[];
  selected: string | null;
  sort: NotesState["preferences"]["sort"];
  onOpen: (id: string) => void;
  onCreate: (id: string) => void;
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const active = pages.filter((p) => !p.effective_archived);
  function branch(parent: string | null, depth: number) {
    if (depth > 12) return null;
    const children = active
      .filter((p) => p.parent_id === parent)
      .sort((a, b) =>
        sort === "title"
          ? a.title.localeCompare(b.title)
          : sort === "updated"
            ? b.updated_at.localeCompare(a.updated_at)
            : a.position - b.position,
      );
    return (
      <ul className="notes-page-tree">
        {children.map((p) => {
          const hasChildren = active.some((c) => c.parent_id === p.id),
            open = !collapsed.has(p.id);
          return (
            <li key={p.id}>
              <div
                className="notes-tree-row"
                style={{ paddingInlineStart: Math.min(depth, 5) * 12 }}
              >
                <button
                  type="button"
                  className={`notes-tree-toggle ${hasChildren ? "" : "is-leaf"}`}
                  aria-label={tr(open ? "collapse" : "expand", {
                    title: p.title || tr("untitled"),
                  })}
                  aria-expanded={hasChildren ? open : undefined}
                  disabled={!hasChildren}
                  onClick={() =>
                    setCollapsed((previous) => {
                      const next = new Set(previous);
                      if (open) next.add(p.id);
                      else next.delete(p.id);
                      return next;
                    })
                  }
                >
                  <Icon name={open ? "down" : "chevron"} size={14} />
                </button>
                <button
                  type="button"
                  className={`application-nav-item ${selected === p.id ? "is-active" : ""}`}
                  aria-current={selected === p.id ? "page" : undefined}
                  onClick={() => onOpen(p.id)}
                >
                  <span className="notes-tree-icon">
                    {p.icon || <Icon name="book" size={16} />}
                  </span>
                  <span className="notes-tree-title">
                    {p.title || tr("untitled")}
                  </span>
                </button>
                <button
                  type="button"
                  className="notes-tree-add"
                  aria-label={`${tr("add_child")} · ${p.title || tr("untitled")}`}
                  onClick={() => onCreate(p.id)}
                >
                  <Icon name="plus" size={14} />
                </button>
              </div>
              {hasChildren && open && branch(p.id, depth + 1)}
            </li>
          );
        })}
      </ul>
    );
  }
  return branch(null, 0);
}
export function PageCard({
  page,
  onOpen,
}: {
  page: PageSummary;
  onOpen: (id: string) => void;
}) {
  return (
    <button
      type="button"
      className="notes-page-card"
      onClick={() => onOpen(page.id)}
    >
      {page.cover !== "none" && (
        <div className={`notes-card-cover notes-cover-${page.cover}`} />
      )}
      <div className="notes-card-body">
        <span className="notes-card-icon">
          {page.icon || <Icon name="book" size={22} />}
        </span>
        <strong>{page.title || tr("untitled")}</strong>
        <p>{page.excerpt || tr("placeholder")}</p>
        <div className="notes-card-footer">
          <time dateTime={page.updated_at}>{dateLabel(page.updated_at)}</time>
          {page.favorite && (
            <span aria-label={tr("favorites")}>
              <Icon name="star" size={14} />
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
export function Library({
  state,
  view,
  onOpen,
  onCreate,
  onImport,
  onTemplates,
  onTemplate,
  onCustomTemplate,
  busy,
}: {
  state: NotesState;
  view: string;
  onOpen: (id: string) => void;
  onCreate: () => void;
  onImport: () => void;
  onTemplates: () => void;
  onTemplate: (template: Template) => void;
  onCustomTemplate: (id: string) => void;
  busy: boolean;
}) {
  const [tag, setTag] = useState("");
  const templates = useApiResource(notesApi.templates, []);
  const active = state.pages.filter((p) => !p.effective_archived);
  const selected =
    view === "archive"
      ? state.pages.filter((p) => p.effective_archived)
      : view === "favorites"
        ? active.filter((p) => p.favorite)
        : active;
  const tags = [...new Set(active.flatMap((p) => p.tags))].sort();
  const visible = selected.filter((p) => !tag || p.tags.includes(tag));
  const recent = [...active]
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .slice(0, 4);
  if (view === "templates")
    return (
      <div className="notes-library">
        <header className="notes-library-heading">
          <p className="notes-eyebrow">{tr("notebook")}</p>
          <h1>{tr("templates")}</h1>
          <p>{tr("templates_subtitle")}</p>
        </header>
        <ErrorMessage message={templates.error} />
        {templates.error && (
          <button className="secondary-button" onClick={templates.reload}>
            {tr("retry")}
          </button>
        )}
        <h2 className="notes-collection-label">{tr("builtin_templates")}</h2>
        <div className="notes-template-grid">
          {templates.data?.map((t) => (
            <button
              type="button"
              className="notes-template-card"
              disabled={busy}
              key={t.id}
              onClick={() => onTemplate(t)}
            >
              <span>{t.icon}</span>
              <strong>{t.title}</strong>
              <p>{t.description}</p>
              <small>{tr("use_template")}</small>
            </button>
          ))}
        </div>
        {active.some((p) => p.is_template) && (
          <>
            <h2 className="notes-collection-label">{tr("your_templates")}</h2>
            <div className="notes-template-grid">
              {active
                .filter((p) => p.is_template)
                .map((p) => (
                  <button
                    type="button"
                    className="notes-template-card"
                    key={p.id}
                    disabled={busy}
                    onClick={() => onCustomTemplate(p.id)}
                  >
                    <span>{p.icon || "📝"}</span>
                    <strong>{p.title || tr("untitled")}</strong>
                    <p>{p.excerpt || tr("template_description")}</p>
                    <small>{tr("use_template")}</small>
                  </button>
                ))}
            </div>
          </>
        )}
      </div>
    );
  return (
    <div className="notes-library">
      <header className="notes-library-heading">
        <div>
          <p className="notes-eyebrow">{tr("notebook")}</p>
          <h1>
            {tr(
              view === "favorites"
                ? "favorites"
                : view === "archive"
                  ? "archive"
                  : "home",
            )}
          </h1>
          <p>{tr("home_subtitle")}</p>
        </div>
        <div className="notes-library-buttons">
          <button
            type="button"
            className="secondary-button"
            disabled={busy}
            onClick={onImport}
          >
            <Icon name="download" />
            {tr("import")}
          </button>
          <button
            type="button"
            className="primary-button"
            disabled={busy}
            onClick={onCreate}
          >
            <Icon name="plus" />
            {tr("new_page")}
          </button>
        </div>
      </header>
      {view === "home" && active.length === 0 ? (
        <div className="notes-empty">
          <div className="notes-empty-art" aria-hidden="true">
            <div className="notes-paper-sheet">
              <span />
              <span />
              <span />
              <span />
            </div>
            <div className="notes-empty-pen">
              <Icon name="edit" size={32} />
            </div>
          </div>
          <p className="notes-eyebrow">{tr("app")}</p>
          <h2>{tr("empty_title")}</h2>
          <p>{tr("empty_subtitle")}</p>
          <div>
            <button
              type="button"
              className="primary-button"
              disabled={busy}
              onClick={onCreate}
            >
              {tr("start_blank")}
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={onTemplates}
            >
              {tr("choose_template")}
            </button>
          </div>
          <small>⌘ / Ctrl + K · {tr("search")}</small>
        </div>
      ) : (
        <>
          {view === "home" && !tag && (
            <section>
              <div className="notes-section-heading">
                <h2>{tr("recent")}</h2>
                <Icon name="timer" />
              </div>
              <div className="notes-recent-grid">
                {recent.map((p) => (
                  <PageCard key={p.id} page={p} onOpen={onOpen} />
                ))}
              </div>
            </section>
          )}
          <section className="notes-library-list">
            <div className="notes-section-heading">
              <h2>
                {tr(
                  view === "home"
                    ? "all_pages"
                    : view === "favorites"
                      ? "favorites"
                      : "archive",
                )}
              </h2>
              <div>
                <span className="muted">
                  {tr("page_count", { count: visible.length })}
                </span>
                {tags.length > 0 && (
                  <select
                    aria-label={tr("filter_tag")}
                    value={tag}
                    onChange={(e) => setTag(e.target.value)}
                  >
                    <option value="">{tr("all_tags")}</option>
                    {tags.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                )}
              </div>
            </div>
            {visible.length ? (
              visible.map((p) => (
                <button
                  type="button"
                  className="notes-library-row"
                  key={p.id}
                  onClick={() => onOpen(p.id)}
                >
                  <span className="notes-row-icon">
                    {p.icon || <Icon name="book" />}
                  </span>
                  <span className="notes-row-title">
                    <strong>{p.title || tr("untitled")}</strong>
                    <span>{p.excerpt || tr("placeholder")}</span>
                  </span>
                  <span className="notes-row-tags">
                    {p.tags.slice(0, 2).map((t) => (
                      <span className="notes-tag" key={t}>
                        {t}
                      </span>
                    ))}
                  </span>
                  <time dateTime={p.updated_at}>{dateLabel(p.updated_at)}</time>
                  <Icon name="chevron" size={16} />
                </button>
              ))
            ) : (
              <div className="notes-empty-small">
                <Icon
                  name={view === "archive" ? "archive" : "book"}
                  size={32}
                />
                <p>
                  {tr(
                    view === "archive"
                      ? "no_archive"
                      : view === "favorites"
                        ? "no_favorites"
                        : "no_results",
                  )}
                </p>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
export function SearchDialog({
  onOpen,
  onClose,
}: {
  onOpen: (id: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState(""),
    [debounced, setDebounced] = useState(""),
    [offset, setOffset] = useState(0),
    [selected, setSelected] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(query);
      setOffset(0);
      setSelected(0);
    }, 180);
    return () => clearTimeout(timer);
  }, [query]);
  const results = useApiResource(
    (signal) => notesApi.search(debounced, signal, offset),
    [debounced, offset],
  );
  function open(id: string) {
    onClose();
    onOpen(id);
  }
  return (
    <Dialog title={tr("search")} onClose={onClose} wide>
      <div className="notes-search-dialog">
        <div className="notes-search-field">
          <Icon name="search" />
          <input
            ref={input}
            role="combobox"
            aria-expanded="true"
            aria-controls="notes-search-results"
            aria-activedescendant={
              results.data?.pages[selected]
                ? `notes-result-${selected}`
                : undefined
            }
            aria-label={tr("search")}
            placeholder={tr("search_placeholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              const pages = results.data?.pages ?? [];
              if (["ArrowDown", "ArrowUp"].includes(e.key)) {
                e.preventDefault();
                setSelected(
                  (n) =>
                    (n +
                      (e.key === "ArrowDown" ? 1 : -1) +
                      Math.max(1, pages.length)) %
                    Math.max(1, pages.length),
                );
              }
              if (e.key === "Enter" && pages[selected]) {
                e.preventDefault();
                open(pages[selected].id);
              }
            }}
          />
        </div>
        <ErrorMessage message={results.error} />
        {results.error && (
          <button
            type="button"
            className="secondary-button"
            onClick={results.reload}
          >
            {tr("retry")}
          </button>
        )}
        {results.loading ? (
          <p role="status">{tr("loading")}</p>
        ) : (
          <div
            id="notes-search-results"
            role="listbox"
            aria-label={tr("pages")}
          >
            {results.data?.pages.map((p, i) => (
              <button
                type="button"
                id={`notes-result-${i}`}
                role="option"
                aria-selected={selected === i}
                className="notes-search-result"
                key={p.id}
                onMouseEnter={() => setSelected(i)}
                onClick={() => open(p.id)}
              >
                <span>{p.icon || <Icon name="book" />}</span>
                <span>
                  <strong>{p.title || tr("untitled")}</strong>
                  <small>{p.excerpt}</small>
                </span>
              </button>
            ))}
            {!results.data?.pages.length && (
              <div className="notes-empty-small">
                <strong>{tr("no_results")}</strong>
                <p>{tr("search_hint")}</p>
              </div>
            )}
          </div>
        )}
        {results.data && results.data.total > offset + 50 && (
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              setOffset(offset + 50);
              setSelected(0);
            }}
          >
            {tr("load_more")}
          </button>
        )}
      </div>
    </Dialog>
  );
}
