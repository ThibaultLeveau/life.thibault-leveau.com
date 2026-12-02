import { useCallback, useEffect, useRef, useState } from "react";
import { tr as common } from "../../shared/i18n";
import { ApplicationFooter } from "../../platform/auth/ApplicationFooter";
import { useApplications } from "../../platform/applications/ApplicationProvider";
import { ProgressionBadge } from "../../platform/progression/ProgressionBadge";
import { useApiResource } from "../../platform/useApiResource";
import {
  ApplicationSidebar,
  ApplicationTopbar,
} from "../../shared/ui/ApplicationNavigation";
import { Icon } from "../../shared/ui/Icon";
import { ApplicationMark } from "../../shared/ui/ApplicationMark";
import { recipesApi } from "./api";
import { Empty, LoadState, NameDialog, Pager } from "./components/common";
import { WebImport } from "./components/WebImport";
import { RecipeEditor } from "./components/RecipeEditor";
import { RecipeDetail } from "./components/RecipeDetail";
import { ListDetail } from "./components/ListDetail";
import { dateLabel, tr } from "./i18n";
import type { PageResult, Recipe, ShoppingList } from "./types";
import "./styles.css";

const tabs = [
  ["recipes", "book"],
  ["lists", "cart"],
  ["templates", "copy"],
  ["archives", "archive"],
] as const;
type Tab = (typeof tabs)[number][0];
type ArchiveKind = "recipes" | "list" | "template";
function readArchiveKind(): ArchiveKind {
  const kind = new URLSearchParams(location.search).get("kind");
  return kind === "recipes" || kind === "template" ? kind : "list";
}
function readView() {
  const params = new URLSearchParams(location.search);
  return {
    tab: tabs.find(([id]) => id === params.get("tab"))?.[0] ?? "recipes",
    id: params.get("id"),
    edit: params.get("edit") === "1",
    shop: params.get("shop") === "1",
    web:
      params.get("import") === "web" &&
      (!params.get("tab") || params.get("tab") === "recipes") &&
      !params.get("id") &&
      params.get("edit") !== "1",
  };
}

export function Page() {
  const [view, setView] = useState(readView),
    [mobile, setMobile] = useState(false),
    [revision, setRevision] = useState(0),
    [q, setQ] = useState(""),
    [offset, setOffset] = useState(0),
    [archiveKind, setArchiveKind] = useState<ArchiveKind>(readArchiveKind),
    [creating, setCreating] = useState(false),
    [override, setOverride] = useState<Recipe | ShoppingList>(),
    [notice, setNotice] = useState("");
  const dirty = useRef(false),
    busy = useRef(false),
    index = useRef(0),
    restoring = useRef(false),
    heading = useRef<HTMLHeadingElement>(null);
  const onDirty = useCallback((value: boolean) => {
      dirty.current = value;
    }, []),
    onBusy = useCallback((value: boolean) => {
      busy.current = value;
    }, []);
  const draft = { onDirty, onBusy };
  const permit = useCallback(() => {
    if (busy.current) {
      window.alert(tr("busy_leave"));
      return false;
    }
    return !dirty.current || window.confirm(tr("unsaved"));
  }, []);
  const applications = useApplications();
  const tracking = applications.items?.find(
    (a) => a.id === "tracking" && a.enabled,
  );
  const catalogue = useApiResource<PageResult<Recipe | ShoppingList>>(
    async (signal) => {
      if (view.id || view.edit || view.web)
        return { items: [], total: 0, offset: 0, limit: 24 };
      const archived = view.tab === "archives";
      if (view.tab === "recipes" || (archived && archiveKind === "recipes"))
        return recipesApi.recipes(q, archived, offset, signal);
      return recipesApi.lists(
        view.tab === "templates" || (archived && archiveKind === "template")
          ? "template"
          : "list",
        archived,
        q,
        offset,
        signal,
      );
    },
    [view.tab, view.id, view.edit, view.web, archiveKind, q, offset, revision],
  );
  const resource = useApiResource<Recipe | ShoppingList | null>(
    (signal) =>
      !view.id
        ? Promise.resolve(null)
        : view.tab === "recipes"
          ? recipesApi.recipe(view.id, undefined, signal)
          : recipesApi.list(view.id, signal),
    [view.tab, view.id, revision],
  );
  const detail =
    override?.id === view.id &&
    (!resource.data || override.version >= resource.data.version)
      ? override
      : resource.data?.id === view.id
        ? resource.data
        : undefined;
  const title = view.web
    ? tr("web_import")
    : view.edit
      ? tr(view.id ? "edit_recipe" : "new_recipe")
      : view.id && detail
        ? detail.title
        : tr(view.tab);
  useEffect(() => {
    index.current = history.state?.recipesIndex ?? 0;
    history.replaceState({ ...history.state, recipesIndex: index.current }, "");
    const pop = (event: PopStateEvent) => {
      if (restoring.current) {
        restoring.current = false;
        return;
      }
      const next = event.state?.recipesIndex ?? 0;
      if (!permit()) {
        restoring.current = true;
        history.go(index.current - next || 1);
        return;
      }
      index.current = next;
      dirty.current = false;
      setCreating(false);
      setView(readView());
      setArchiveKind(readArchiveKind());
      setRevision((r) => r + 1);
      setMobile(false);
      setOverride(undefined);
    };
    const unload = (event: BeforeUnloadEvent) => {
      if (dirty.current || busy.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("popstate", pop);
    window.addEventListener("beforeunload", unload);
    return () => {
      window.removeEventListener("popstate", pop);
      window.removeEventListener("beforeunload", unload);
    };
  }, [permit]);
  useEffect(() => {
    document.title = `${title} · ${tr("app")} · LifeOS`;
    heading.current?.focus({ preventScroll: true });
  }, [title, view.tab, view.shop]);
  function go(
    tab: Tab,
    id: string | null = null,
    edit = false,
    shop = false,
    accepted = false,
    web = false,
    archiveSelection = archiveKind,
  ) {
    if (!accepted && !permit()) return;
    dirty.current = false;
    busy.current = false;
    setCreating(false);
    setMobile(false);
    setQ("");
    setOffset(0);
    setNotice("");
    if (view.id !== id || view.tab !== tab) setOverride(undefined);
    const params = new URLSearchParams({ tab });
    if (id) params.set("id", id);
    if (edit) params.set("edit", "1");
    if (shop) params.set("shop", "1");
    if (web) params.set("import", "web");
    if (tab === "archives") {
      params.set("kind", archiveSelection);
      setArchiveKind(archiveSelection);
    }
    index.current++;
    history.pushState({ recipesIndex: index.current }, "", `?${params}`);
    setView({ tab, id, edit, shop, web });
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function open(item: Recipe | ShoppingList, accepted = false) {
    go(
      "servings" in item
        ? "recipes"
        : item.archived_at
          ? "archives"
          : item.kind === "template"
            ? "templates"
            : "lists",
      item.id,
      false,
      false,
      accepted,
      false,
      "kind" in item ? item.kind : "recipes",
    );
    setOverride(item);
  }
  function changed(list: ShoppingList) {
    if (Boolean(detail?.archived_at) !== Boolean(list.archived_at)) {
      open(list, true);
      setNotice(
        tr(list.archived_at ? "list_archived_notice" : "list_restored_notice"),
      );
    } else setOverride(list);
  }
  function create() {
    if (view.tab === "recipes") go("recipes", null, true);
    else if (permit()) setCreating(true);
  }
  const currentIcon = tabs.find(([tab]) => tab === view.tab)![1];
  const isCatalogue = !view.id && !view.edit && !view.web;
  return (
    <div className="ui-scope recipes-shell">
      <ApplicationSidebar
        name={tr("app")}
        icon="book"
        label={tr("app")}
        mainId="recipes-main"
        open={mobile}
        onOpenChange={setMobile}
        footer={
          <ApplicationFooter
            documentation="recipes"
            beforeSessionChange={permit}
          />
        }
      >
        <nav>
          {tabs.map(([id, icon]) => (
            <button
              key={id}
              className={`application-nav-item ${view.tab === id ? "is-active" : ""}`}
              aria-current={view.tab === id ? "page" : undefined}
              onClick={() => go(id)}
            >
              <Icon name={icon} />
              {tr(id)}
            </button>
          ))}
          <a
            className="application-nav-item"
            href="/settings?application=recipes"
            onClick={(event) => {
              if (
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey
              )
                return;
              if (!permit()) event.preventDefault();
              else dirty.current = false;
            }}
          >
            <Icon name="settings" />
            {common("settings")}
          </a>
        </nav>
      </ApplicationSidebar>
      <main id="recipes-main" className="recipes-main" tabIndex={-1}>
        <ApplicationTopbar
          name={tr("app")}
          current={title}
          mainId="recipes-main"
          open={mobile}
          onOpenChange={setMobile}
          status={<ProgressionBadge applicationId="recipes" />}
        />
        <div
          className={`recipes-content ${isCatalogue ? "recipes-catalogue" : "recipes-object"}`}
        >
          {(view.id || view.edit || view.web) && (
            <button className="recipes-back" onClick={() => go(view.tab)}>
              <Icon name="chevron" />
              {tr("back")}
            </button>
          )}
          <header
            className={`recipes-heading ${isCatalogue ? "recipes-heading-catalogue" : ""}`}
          >
            <div className="recipes-heading-identity">
              {isCatalogue && <ApplicationMark icon="book" size={56} />}
              <div className="recipes-heading-copy">
                {isCatalogue && (
                  <p className="eyebrow">
                    {tr("app")} <span>· {tr("eyebrow")}</span>
                  </p>
                )}
                <h1 ref={heading} tabIndex={-1}>
                  {title}
                </h1>
                {!view.id && !view.edit && !view.web && (
                  <p className="muted">{tr(`${view.tab}_subtitle`)}</p>
                )}
              </div>
            </div>
            {isCatalogue && view.tab !== "archives" && (
              <div className="recipes-heading-actions">
                <button
                  className="primary-button"
                  onClick={create}
                  aria-label={tr(
                    view.tab === "recipes"
                      ? "new_recipe"
                      : view.tab === "templates"
                        ? "new_template"
                        : "new_list",
                  )}
                >
                  <Icon name="plus" />
                  <span className="recipes-action-wide">
                    {tr(
                      view.tab === "recipes"
                        ? "new_recipe"
                        : view.tab === "templates"
                          ? "new_template"
                          : "new_list",
                    )}
                  </span>
                  <span className="recipes-action-short" aria-hidden="true">
                    {tr(
                      view.tab === "templates"
                        ? "create_template_short"
                        : "create_short",
                    )}
                  </span>
                </button>
                {view.tab === "recipes" && (
                  <button
                    className="secondary-button"
                    aria-label={tr("web_import")}
                    onClick={() =>
                      go("recipes", null, false, false, false, true)
                    }
                  >
                    <Icon name="sparkles" />
                    <span className="recipes-action-wide">
                      {tr("web_import")}
                    </span>
                    <span className="recipes-action-short" aria-hidden="true">
                      {tr("import_short")}
                    </span>
                  </button>
                )}
              </div>
            )}
          </header>
          {notice && (
            <p className="recipes-notice" role="status">
              <Icon name="check" />
              {notice}
            </p>
          )}
          {view.web && (
            <WebImport
              onSaved={(recipe) => open(recipe, true)}
              onCancel={() => go("recipes", null, false, false, true)}
              {...draft}
            />
          )}
          {view.id && <LoadState {...resource} />}
          {view.edit && (!view.id || (detail && "servings" in detail)) && (
            <RecipeEditor
              key={view.id ?? "new"}
              existing={detail && "servings" in detail ? detail : undefined}
              onCancel={() => go("recipes", view.id)}
              onSaved={(r) => open(r, true)}
              {...draft}
            />
          )}
          {view.id &&
            detail &&
            !view.edit &&
            ("servings" in detail ? (
              <RecipeDetail
                key={detail.id}
                recipe={detail}
                onEdit={() => go("recipes", detail.id, true)}
                onChanged={() => {
                  go(
                    detail.archived_at ? "recipes" : "archives",
                    null,
                    false,
                    false,
                    true,
                    false,
                    "recipes",
                  );
                }}
                onList={(list) => open(list, true)}
                {...draft}
              />
            ) : (
              <ListDetail
                key={`${detail.id}:${view.shop}:${Boolean(detail.archived_at)}:${revision}`}
                list={detail}
                shop={
                  view.shop &&
                  !detail.archived_at &&
                  !detail.completed_at &&
                  detail.kind === "list"
                }
                onShop={(shop) => go(view.tab, detail.id, false, shop)}
                onChanged={changed}
                onCopy={(list) => open(list, true)}
                {...draft}
              />
            ))}
          {view.id && !view.edit && (
            <button
              className="recipes-reload"
              onClick={() => {
                if (permit()) {
                  setOverride(undefined);
                  setRevision((r) => r + 1);
                }
              }}
            >
              {tr("refresh")}
            </button>
          )}
          {!view.id && !view.edit && !view.web && (
            <>
              <div className="recipes-toolbar">
                {catalogue.data && (
                  <span className="recipes-result-count" role="status">
                    {tr("result_count", { count: catalogue.data.total })}
                  </span>
                )}
                <label className="recipes-search">
                  <Icon name="search" />
                  <span className="sr-only">{tr("search")}</span>
                  <input
                    type="search"
                    maxLength={160}
                    placeholder={tr("search")}
                    value={q}
                    onChange={(e) => {
                      setQ(e.target.value);
                      setOffset(0);
                    }}
                  />
                </label>
                {view.tab === "archives" && (
                  <label>
                    <span className="sr-only">{tr("archives")}</span>
                    <select
                      value={archiveKind}
                      onChange={(e) => {
                        go(
                          "archives",
                          null,
                          false,
                          false,
                          false,
                          false,
                          e.target.value as ArchiveKind,
                        );
                      }}
                    >
                      <option value="recipes">{tr("recipes")}</option>
                      <option value="list">{tr("lists")}</option>
                      <option value="template">{tr("templates")}</option>
                    </select>
                  </label>
                )}
              </div>
              <LoadState {...catalogue} />
              {catalogue.data?.items.length === 0 &&
                !catalogue.loading &&
                (q ? (
                  <p className="recipes-empty-inline">{tr("empty_search")}</p>
                ) : (
                  <Empty icon={currentIcon} title={tr(`empty_${view.tab}`)}>
                    {tr(`empty_${view.tab}_hint`)}
                  </Empty>
                ))}
              <div className="recipes-cards">
                {catalogue.data?.items.map((item) => (
                  <button
                    className={`recipes-card ${"kind" in item ? "recipes-shopping-card" : "recipes-recipe-card"}`}
                    key={item.id}
                    onClick={() => open(item)}
                  >
                    {"kind" in item && (
                      <span className="recipes-card-icon">
                        <Icon
                          name={item.kind === "template" ? "copy" : "cart"}
                          size={24}
                        />
                      </span>
                    )}
                    <div>
                      <h2>{item.title}</h2>
                      <span className="recipes-card-meta">
                        {"servings" in item
                          ? tr("for_people", { count: item.base_servings })
                          : tr(
                              item.completed_at
                                ? "completed"
                                : item.archived_at && item.kind === "list"
                                  ? "archived_list"
                                  : item.kind === "template"
                                    ? "templates"
                                    : "open",
                            )}
                      </span>
                      <p className="recipes-card-description">
                        {tr("kind" in item ? "shopping_items" : "items", {
                          count: item.items.length,
                        })}
                      </p>
                      {"servings" in item && item.instructions && (
                        <p className="recipes-card-excerpt" aria-hidden="true">
                          {item.instructions.slice(0, 240)}
                        </p>
                      )}
                      {"kind" in item && item.kind === "list" && (
                        <>
                          <span className="recipes-card-progress-label">
                            {tr("progress", {
                              done: item.items.filter((i) => i.checked).length,
                              total: item.items.length,
                            })}
                          </span>
                          <progress
                            max={Math.max(1, item.items.length)}
                            value={item.items.filter((i) => i.checked).length}
                            aria-label={tr("progress", {
                              done: item.items.filter((i) => i.checked).length,
                              total: item.items.length,
                            })}
                          />
                        </>
                      )}
                      <small>
                        {"kind" in item
                          ? tr(
                              item.completed_at ? "finished_on" : "updated_on",
                              {
                                date: dateLabel(
                                  item.completed_at ?? item.updated_at,
                                ),
                              },
                            )
                          : dateLabel(item.updated_at)}
                      </small>
                    </div>
                    <Icon name="chevron" />
                  </button>
                ))}
              </div>
              {catalogue.data && (
                <Pager {...catalogue.data} onChange={setOffset} />
              )}
              <details className="recipes-quests">
                <summary>
                  <Icon name="flag" />
                  {tr("quests_title")}
                </summary>
                <div>
                  <p>{tr("quests_hint")}</p>
                  {tracking && (
                    <a
                      href={`${tracking.path}?tab=achievements&application=recipes`}
                    >
                      {tr("quests")}
                    </a>
                  )}
                </div>
              </details>
            </>
          )}
        </div>
        {creating && (
          <NameDialog
            title={tr(view.tab === "templates" ? "new_template" : "new_list")}
            onSave={async (name) => {
              const item = await recipesApi.createList(
                name,
                view.tab === "templates" ? "template" : "list",
              );
              open(item, true);
            }}
            onClose={() => setCreating(false)}
            {...draft}
          />
        )}
      </main>
    </div>
  );
}
