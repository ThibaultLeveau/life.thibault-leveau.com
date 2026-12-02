import { useCallback, useEffect, useRef, useState } from "react";
import { ApplicationFooter } from "../../platform/auth/ApplicationFooter";
import { useApplications } from "../../platform/applications/ApplicationProvider";
import { ProgressionBadge } from "../../platform/progression/ProgressionBadge";
import { useApiAction, useApiResource } from "../../platform/useApiResource";
import {
  ApplicationSidebar,
  ApplicationTopbar,
} from "../../shared/ui/ApplicationNavigation";
import { ApplicationMark } from "../../shared/ui/ApplicationMark";
import { ErrorMessage } from "../../shared/ui/Dialog";
import { Icon, type IconName } from "../../shared/ui/Icon";
import { okrApi } from "./api";
import { Empty, LoadState } from "./components/common";
import { ObjectiveBoard } from "./components/ObjectiveBoard";
import { ObjectiveList } from "./components/ObjectiveList";
import { ObjectiveCard } from "./components/ObjectiveCard";
import { ObjectiveDetail } from "./components/ObjectiveDetail";
import { ObjectiveEditor } from "./components/ObjectiveEditor";
import { ObjectiveTree } from "./components/ObjectiveTree";
import { Retrospective } from "./components/Retrospective";
import { number, quarterLabel, tr } from "./i18n";
import {
  horizons,
  resultProgress,
  type Domain,
  type Horizon,
  type Objective,
  type Status,
} from "./types";
import "./styles.css";
const tabs = [
  ["horizons", "flag"],
  ["tree", "route"],
  ["quarter", "board"],
  ["achievements", "check"],
  ["archives", "archive"],
  ["settings", "settings"],
] as const satisfies readonly (readonly [string, IconName])[];
type Tab = (typeof tabs)[number][0];
function readView() {
  const params = new URLSearchParams(location.search);
  return {
    tab: tabs.find(([id]) => id === params.get("tab"))?.[0] ?? "horizons",
    edit: params.get("edit"),
  };
}
export function Page() {
  const [view, setView] = useState(readView),
    [mobile, setMobile] = useState(false),
    [revision, setRevision] = useState(0),
    [layout, setLayout] = useState<"list" | "kanban">("list"),
    [horizon, setHorizon] = useState<Horizon>("ten_year"),
    [domain, setDomain] = useState<Domain | "all">("all"),
    [quarter, setQuarter] = useState(""),
    [selected, setSelected] = useState<string | null>(null),
    [notice, setNotice] = useState("");
  const dirty = useRef(false),
    pending = useRef(false),
    heading = useRef<HTMLHeadingElement>(null),
    index = useRef(0),
    restoring = useRef(false);
  const onDirty = useCallback((v: boolean) => {
      dirty.current = v;
    }, []),
    onBusy = useCallback((v: boolean) => {
      pending.current = v;
    }, []);
  const { items: applications } = useApplications();
  const tracking = applications?.find((a) => a.id === "tracking" && a.enabled);
  const resource = useApiResource(
    async (signal) => {
      const [active, archived, settings] = await Promise.all([
        okrApi.objectives(false, signal),
        okrApi.objectives(true, signal),
        okrApi.settings(signal),
      ]);
      return { active, archived, settings };
    },
    [revision],
    { keepPrevious: true },
  );
  const action = useApiAction();
  const writing = useRef(false);
  writing.current = action.busy;
  const permit = useCallback(() => {
    if (pending.current || writing.current) {
      window.alert(tr("busy_leave"));
      return false;
    }
    return !dirty.current || window.confirm(tr("unsaved"));
  }, []);
  useEffect(() => {
    index.current = history.state?.okrIndex ?? 0;
    history.replaceState({ ...history.state, okrIndex: index.current }, "");
    const pop = (event: PopStateEvent) => {
      if (restoring.current) {
        restoring.current = false;
        return;
      }
      const next = event.state?.okrIndex ?? 0;
      if (!permit()) {
        restoring.current = true;
        history.go(index.current - next);
        return;
      }
      index.current = next;
      dirty.current = false;
      setSelected(null);
      setView(readView());
      setMobile(false);
    };
    const unload = (e: BeforeUnloadEvent) => {
      if (dirty.current || pending.current || writing.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("popstate", pop);
    window.addEventListener("beforeunload", unload);
    return () => {
      window.removeEventListener("popstate", pop);
      window.removeEventListener("beforeunload", unload);
    };
  }, [permit]);
  const title = view.edit
    ? tr(view.edit === "new" ? "new_objective" : "edit_objective")
    : tr(view.tab);
  useEffect(() => {
    document.title = `${title} · ${tr("app")} · LifeOS`;
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [title, view.tab, view.edit]);
  function choose(tab: Tab, edit: string | null = null, saved = false) {
    if (!saved && !permit()) return;
    dirty.current = false;
    setSelected(null);
    setMobile(false);
    if (tab === "settings") {
      window.location.assign("/settings?application=okr");
      return;
    }
    const params = new URLSearchParams({ tab });
    if (edit) params.set("edit", edit);
    if (!saved) index.current++;
    history[saved ? "replaceState" : "pushState"](
      { okrIndex: index.current },
      "",
      `?${params}`,
    );
    setView({ tab, edit });
  }
  function open(id: string) {
    if (!permit()) return;
    dirty.current = false;
    setSelected(id);
  }
  function refresh() {
    setRevision((v) => v + 1);
  }
  function accepted(o: Objective, close = false) {
    dirty.current = false;
    setNotice(
      o.archived_at
        ? tr("archive_message")
        : o.status === "done" &&
            all.find((item) => item.id === o.id)?.status !== "done"
          ? tr("completion_message", {
              quarter: quarterLabel(o.completed_quarter!),
            })
          : tr("saved_message"),
    );
    if (close) setSelected(null);
    refresh();
  }
  function move(o: Objective, status: Status, position = 10000) {
    void action.run(
      () => okrApi.move(o, status, position),
      (value) => accepted(value),
    );
  }
  const all = [
    ...(resource.data?.active ?? []),
    ...(resource.data?.archived ?? []),
  ];
  const active = resource.data?.active ?? [],
    settings = resource.data?.settings;
  const shownQuarter = quarter || settings?.current_quarter || "";
  const filter = (o: Objective) => domain === "all" || o.domain === domain;
  const current = all.find((o) => o.id === selected),
    existing = all.find((o) => o.id === view.edit);
  const quarterOptions = new Set([
    shownQuarter,
    settings?.current_quarter ?? "",
    ...active.map((o) => o.planned_quarter ?? ""),
    ...active.map((o) => o.completed_quarter ?? ""),
  ]);
  if (settings) {
    const year = Number(settings.current_quarter.slice(0, 4));
    for (let y = year - 1; y <= year + 1; y++)
      for (let q = 1; q <= 4; q++) quarterOptions.add(`${y}-Q${q}`);
  }
  const horizonObjectives = active.filter(
    (o) => o.horizon === horizon && filter(o),
  );
  const board = active.filter(
    (o) =>
      o.horizon === "quarterly" &&
      filter(o) &&
      (o.status === "done"
        ? o.completed_quarter === shownQuarter
        : !!o.planned_quarter && o.planned_quarter <= shownQuarter),
  );
  const card = (o: Objective) => (
    <ObjectiveCard
      key={o.id}
      objective={o}
      parent={all.find((p) => p.id === o.parent_id)}
      today={settings!.today}
      busy={action.busy || resource.loading}
      onOpen={() => open(o.id)}
      onMove={(status, position) => move(o, status, position)}
    />
  );
  return (
    <div className="ui-scope okr-shell">
      <ApplicationSidebar
        name={tr("app")}
        icon="flag"
        label={tr("navigation")}
        mainId="okr-main"
        open={mobile}
        onOpenChange={setMobile}
        footer={
          <ApplicationFooter documentation="okr" beforeSessionChange={permit} />
        }
      >
        <nav aria-label={tr("app")}>
          {tabs.map(([id, icon]) => (
            <button
              key={id}
              className={`application-nav-item ${view.tab === id ? "is-active" : ""}`}
              aria-current={view.tab === id ? "page" : undefined}
              onClick={() => choose(id)}
            >
              <Icon name={icon} />
              {tr(id)}
            </button>
          ))}
        </nav>
      </ApplicationSidebar>
      <main id="okr-main" className="okr-main" tabIndex={-1}>
        <ApplicationTopbar
          status={<ProgressionBadge applicationId="okr" />}
          name={tr("app")}
          current={title}
          mainId="okr-main"
          open={mobile}
          onOpenChange={setMobile}
        />
        <div
          className={`okr-content ${!view.edit ? (view.tab === "horizons" ? "okr-home" : view.tab === "tree" ? "okr-tree-page" : "") : ""}`}
        >
          <header className="okr-page-heading">
            <div className="okr-heading-copy">
              <div className="okr-brand-heading">
                <ApplicationMark icon="flag" size={48} />
                <div>
                  <p className="eyebrow">{tr("app")}</p>
                  <h1 ref={heading} tabIndex={-1}>
                    {title}
                  </h1>
                </div>
              </div>
              {!view.edit && (
                <p className="okr-page-description">
                  {tr(`${view.tab}_subtitle`)}
                </p>
              )}
            </div>
            {!view.edit &&
              (view.tab === "horizons" ||
                view.tab === "quarter" ||
                view.tab === "tree") && (
                <button
                  className="primary-button okr-create"
                  title={tr("new_objective")}
                  onClick={() => {
                    if (view.tab === "quarter") setHorizon("quarterly");
                    choose(view.tab, "new");
                  }}
                >
                  <Icon name="plus" />
                  <span>{tr("new_objective")}</span>
                </button>
              )}
          </header>
          {notice && (
            <p role="status" className="okr-notice">
              <Icon name="check" />
              {notice}
            </p>
          )}
          <LoadState {...resource} />
          <ErrorMessage message={action.error} />
          {settings &&
            resource.data &&
            (view.edit ? (
              view.edit === "new" || existing ? (
                <ObjectiveEditor
                  key={view.edit}
                  existing={existing}
                  initialHorizon={horizon}
                  objectives={all}
                  today={settings.today}
                  onDirty={onDirty}
                  onBusy={onBusy}
                  onCancel={() => choose(view.tab)}
                  onSaved={(o) => {
                    accepted(o);
                    setHorizon(o.horizon);
                    choose(
                      view.tab === "tree"
                        ? "tree"
                        : o.horizon === "quarterly"
                          ? "quarter"
                          : "horizons",
                      null,
                      true,
                    );
                  }}
                />
              ) : (
                <Empty title={tr("not_found")} />
              )
            ) : (
              <>
                {view.tab === "tree" && (
                  <ObjectiveTree
                    objectives={all}
                    domain={domain}
                    onDomainChange={setDomain}
                    onOpen={open}
                    onCreate={() => choose("tree", "new")}
                  />
                )}
                {view.tab === "horizons" && (
                  <>
                    <dl className="okr-overview" aria-label={tr("overview")}>
                      <div>
                        <dt>{tr("in_progress")}</dt>
                        <dd>
                          {number(
                            active.filter((o) => o.status === "in_progress")
                              .length,
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt>
                          {tr("finished_short")}
                          <span className="okr-stat-context">
                            {quarterLabel(settings.current_quarter)}
                          </span>
                        </dt>
                        <dd>
                          {number(
                            all.filter(
                              (o) =>
                                o.completed_quarter ===
                                settings.current_quarter,
                            ).length,
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt
                          title={tr("results_reached")}
                          aria-label={tr("results_reached")}
                        >
                          {tr("results_reached_short")}
                        </dt>
                        <dd>
                          {number(
                            active
                              .flatMap((o) => o.key_results)
                              .filter((k) => resultProgress(k) === 100).length,
                          )}
                        </dd>
                      </div>
                    </dl>
                    <div
                      className="okr-horizons"
                      role="group"
                      aria-label={tr("horizon")}
                    >
                      {horizons.map((h) => (
                        <button
                          key={h}
                          aria-pressed={horizon === h}
                          onClick={() => setHorizon(h)}
                        >
                          <strong>{tr(h)}</strong>
                          <small>
                            {
                              active.filter((o) => o.horizon === h && filter(o))
                                .length
                            }
                          </small>
                        </button>
                      ))}
                    </div>
                    <div className="okr-toolbar okr-home-toolbar">
                      <div
                        className="okr-view-switch"
                        role="group"
                        aria-label={tr("view")}
                      >
                        {(["list", "kanban"] as const).map((value) => (
                          <button
                            key={value}
                            aria-pressed={layout === value}
                            title={tr(
                              value === "list" ? "list_view" : "kanban_view",
                            )}
                            onClick={() => setLayout(value)}
                          >
                            <Icon name={value === "list" ? "list" : "board"} />
                            <span>
                              {tr(
                                value === "list" ? "list_view" : "kanban_view",
                              )}
                            </span>
                          </button>
                        ))}
                      </div>
                      <label>
                        <span>{tr("domain")}</span>
                        <select
                          value={domain}
                          onChange={(e) =>
                            setDomain(e.target.value as Domain | "all")
                          }
                        >
                          <option value="all">{tr("all_domains_short")}</option>
                          <option value="personal">{tr("personal")}</option>
                          <option value="professional">
                            {tr("professional")}
                          </option>
                        </select>
                      </label>
                    </div>
                    <p className="okr-horizon-guide">
                      {tr(`guide_${horizon}`)}
                    </p>
                    {horizonObjectives.length ? (
                      layout === "list" ? (
                        <ObjectiveList
                          objectives={horizonObjectives}
                          onOpen={open}
                        />
                      ) : (
                        <ObjectiveBoard
                          objectives={horizonObjectives}
                          all={all}
                          horizon={horizon}
                          today={settings.today}
                          busy={action.busy || resource.loading}
                          compact
                          onOpen={open}
                          onMove={move}
                        />
                      )
                    ) : (
                      <Empty
                        title={
                          active.length ? tr("no_match") : tr("empty_title")
                        }
                        action={
                          <button
                            className="secondary-button"
                            onClick={() => choose("horizons", "new")}
                          >
                            <Icon name="plus" />
                            {tr("new_objective")}
                          </button>
                        }
                      >
                        {tr("empty_body")}
                      </Empty>
                    )}
                  </>
                )}
                {view.tab === "quarter" && (
                  <>
                    <div className="okr-toolbar">
                      <label>
                        {tr("quarter_select")}
                        <select
                          value={shownQuarter}
                          onChange={(e) => setQuarter(e.target.value)}
                        >
                          {[...quarterOptions]
                            .filter(Boolean)
                            .sort()
                            .reverse()
                            .map((q) => (
                              <option key={q} value={q}>
                                {quarterLabel(q)}
                              </option>
                            ))}
                        </select>
                      </label>
                      <label>
                        <span>{tr("domain")}</span>
                        <select
                          value={domain}
                          onChange={(e) =>
                            setDomain(e.target.value as Domain | "all")
                          }
                        >
                          <option value="all">{tr("all_domains_short")}</option>
                          <option value="personal">{tr("personal")}</option>
                          <option value="professional">
                            {tr("professional")}
                          </option>
                        </select>
                      </label>
                    </div>
                    <ObjectiveBoard
                      objectives={board}
                      all={all}
                      horizon="quarterly"
                      today={settings.today}
                      quarter={shownQuarter}
                      busy={action.busy || resource.loading}
                      onOpen={open}
                      onMove={move}
                    />
                  </>
                )}
                {view.tab === "achievements" && (
                  <Retrospective
                    currentQuarter={settings.current_quarter}
                    revision={revision}
                  />
                )}
                {view.tab === "archives" &&
                  (resource.data.archived.length ? (
                    <div className="okr-grid">
                      {resource.data.archived.map(card)}
                    </div>
                  ) : (
                    <Empty title={tr("empty_archive")} />
                  ))}
                {(view.tab === "horizons" || view.tab === "quarter") && (
                  <aside className="okr-quests-note">
                    <Icon name="flag" />
                    <p>
                      {tr("quests_hint")}
                      {tracking && (
                        <>
                          {" "}
                          <a
                            href={`${tracking.path}?tab=achievements&application=okr`}
                          >
                            {tr("quests_link")}
                          </a>
                        </>
                      )}
                    </p>
                  </aside>
                )}
              </>
            ))}
        </div>
      </main>
      {current && (
        <ObjectiveDetail
          key={current.id}
          objective={current}
          objectives={all}
          onClose={() => {
            if (permit()) {
              dirty.current = false;
              setSelected(null);
            }
          }}
          onEdit={() => choose(view.tab, current.id)}
          onOpen={open}
          onSaved={accepted}
          onDirty={onDirty}
          onBusy={onBusy}
        />
      )}
    </div>
  );
}
