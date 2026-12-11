import { useCallback, useEffect, useRef, useState } from "react";
import { ApplicationFooter } from "../../platform/auth/ApplicationFooter";
import {
  navigateLocation,
  onHistoryNavigation,
  replaceLocation,
  useNavigationGuard,
} from "../../platform/navigation";
import { useApiResource } from "../../platform/useApiResource";
import { tr as common } from "../../shared/i18n";
import {
  ApplicationSidebar,
  ApplicationTopbar,
} from "../../shared/ui/ApplicationNavigation";
import { ApplicationMark } from "../../shared/ui/ApplicationMark";
import { ErrorMessage } from "../../shared/ui/Dialog";
import { Icon } from "../../shared/ui/Icon";
import { agendaApi } from "./api";
import { BlockDetail } from "./components/BlockDetail";
import { EntryEditor } from "./components/EntryEditor";
import { TimeGrid } from "./components/TimeGrid";
import { addDays, boundedDate, dayLabel, monday, today, tr } from "./i18n";
import type { EntryFields, Occurrence, View } from "./types";
import "./styles.css";

function locationState() {
  const q = new URLSearchParams(location.search),
    day = q.get("date");
  return {
    date:
      day &&
      /^\d{4}-\d{2}-\d{2}$/.test(day) &&
      !Number.isNaN(Date.parse(day)) &&
      day >= "1900-01-01" &&
      day <= "9998-12-31" &&
      new Date(`${day}T12:00:00Z`).toISOString().slice(0, 10) === day
        ? day
        : today(),
    view: (q.get("view") === "day" ||
    (q.get("view") !== "week" && matchMedia("(max-width: 800px)").matches)
      ? "day"
      : "week") as View,
    task: q.get("task"),
  };
}
export function Page() {
  const [route, setRoute] = useState(locationState);
  const [mobile, setMobile] = useState(false);
  const [notice, setNotice] = useState("");
  const [detail, setDetail] = useState<Occurrence>();
  const [editor, setEditor] = useState<{
    initial: EntryFields;
    occurrence?: Occurrence;
  }>();
  const dirty = useRef(false),
    busy = useRef(false);
  const onDirty = useCallback((v: boolean) => {
    dirty.current = v;
  }, []);
  const onBusy = useCallback((v: boolean) => {
    busy.current = v;
  }, []);
  const permit = useCallback(() => {
    if (busy.current) {
      window.alert(tr("busy_leave"));
      return false;
    }
    return !dirty.current || window.confirm(tr("unsaved"));
  }, []);
  useNavigationGuard(permit);
  const since = route.view === "week" ? monday(route.date) : route.date;
  const until = route.view === "week" ? boundedDate(addDays(since, 6)) : since;
  const days = Array.from(
    {
      length:
        route.view === "week"
          ? Math.round((Date.parse(until) - Date.parse(since)) / 86400000) + 1
          : 1,
    },
    (_, index) => addDays(since, index),
  );
  const read = useApiResource(
    (signal) => agendaApi.calendar(since, until, signal),
    [since, until],
  );
  const planned = useApiResource(
    (signal) =>
      route.task
        ? agendaApi.task(route.task, signal)
        : Promise.resolve(undefined),
    [route.task],
  );
  const reload = useRef(read.reload);
  reload.current = read.reload;
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") reload.current();
    };
    window.addEventListener("focus", refresh);
    window.addEventListener("life-data-changed", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("life-data-changed", refresh);
    };
  }, []);
  useEffect(
    () =>
      onHistoryNavigation(() => {
        setRoute(locationState());
        setEditor(undefined);
        setDetail(undefined);
        dirty.current = false;
      }),
    [],
  );
  useEffect(() => {
    document.title = `${tr("app")} · LifeOS`;
    const unload = (e: BeforeUnloadEvent) => {
      if (dirty.current || busy.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", unload);
    return () => window.removeEventListener("beforeunload", unload);
  }, []);
  function choose(patch: Partial<typeof route>, check = true) {
    if (check && !permit()) return;
    const next = { ...route, ...patch };
    next.date = boundedDate(next.date);
    const q = new URLSearchParams({ date: next.date, view: next.view });
    if (next.task) q.set("task", next.task);
    replaceLocation(`/agenda?${q}`);
    setRoute(next);
    setMobile(false);
  }
  function add(date = route.date, hour = 9) {
    if (route.task && (!planned.data || planned.data.archived)) return;
    setEditor({
      initial: {
        title: "",
        kind: "work",
        date,
        start_time: `${String(hour).padStart(2, "0")}:00`,
        end_time:
          hour === 23 ? "23:59" : `${String(hour + 1).padStart(2, "0")}:00`,
        timezone:
          Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Paris",
        recurrence: null,
      },
    });
  }
  function plannedDone() {
    choose({ task: null }, false);
    setNotice(tr("planned"));
  }
  return (
    <div className="ui-scope agenda-shell">
      <ApplicationSidebar
        name={tr("app")}
        icon="agenda"
        label={tr("navigation")}
        mainId="agenda-main"
        open={mobile}
        onOpenChange={setMobile}
        footer={
          <ApplicationFooter
            documentation="agenda"
            beforeSessionChange={permit}
          />
        }
      >
        {(["week", "day"] as const).map((view) => (
          <button
            key={view}
            className={`application-nav-item ${route.view === view ? "is-active" : ""}`}
            aria-current={route.view === view ? "page" : undefined}
            onClick={() => choose({ view })}
          >
            <Icon name={view === "week" ? "calendar" : "list"} />
            {tr(view)}
          </button>
        ))}
        <a
          className="application-nav-item"
          href="/settings?application=agenda"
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
            navigateLocation("/settings?application=agenda");
          }}
        >
          <Icon name="settings" />
          {common("settings")}
        </a>
      </ApplicationSidebar>
      <main id="agenda-main" className="agenda-main" tabIndex={-1}>
        <ApplicationTopbar
          name={tr("app")}
          current={tr(route.view)}
          mainId="agenda-main"
          open={mobile}
          onOpenChange={setMobile}
        />
        <div className="agenda-content">
          <div className="agenda-heading">
            <div className="agenda-brand-heading">
              <ApplicationMark icon="agenda" size={44} />
              <div>
                <h1>{tr("heading")}</h1>
                <p className="muted">{tr("tagline")}</p>
              </div>
            </div>
            <button
              className="primary-button"
              disabled={
                !!route.task && (!planned.data || planned.data.archived)
              }
              onClick={() => add()}
            >
              <Icon name="plus" />
              {tr("add")}
            </button>
          </div>
          {route.task && (
            <div
              className="agenda-planning"
              role="region"
              aria-label={tr("tasks")}
            >
              <div>
                <strong>
                  {planned.data
                    ? tr("plan", { title: planned.data.title })
                    : tr("loading")}
                </strong>
                <p>{tr("plan_hint")}</p>
                <ErrorMessage message={planned.error} />
                {planned.error && (
                  <button className="text-button" onClick={planned.reload}>
                    {tr("retry")}
                  </button>
                )}
              </div>
              <button
                className="secondary-button"
                disabled={!planned.data || planned.data.archived}
                onClick={() => add()}
              >
                {tr("new_block")}
              </button>
              <button
                className="icon-button"
                aria-label={tr("stop_planning")}
                onClick={() => choose({ task: null })}
              >
                <Icon name="x" />
              </button>
            </div>
          )}
          <div className="agenda-toolbar">
            <div className="agenda-period-controls">
              <button
                className="icon-button"
                aria-label={tr("previous")}
                onClick={() =>
                  choose({
                    date: addDays(route.date, route.view === "week" ? -7 : -1),
                  })
                }
              >
                <span className="agenda-previous-icon">
                  <Icon name="chevron" />
                </span>
              </button>
              <button
                className="secondary-button"
                onClick={() => choose({ date: today() })}
              >
                {tr("today")}
              </button>
              <button
                className="icon-button"
                aria-label={tr("next")}
                onClick={() =>
                  choose({
                    date: addDays(route.date, route.view === "week" ? 7 : 1),
                  })
                }
              >
                <Icon name="chevron" />
              </button>
            </div>
            <label className="agenda-date-picker entity-form">
              <span className="sr-only">{tr("date")}</span>
              <input
                aria-label={tr("date")}
                type="date"
                min="1900-01-01"
                max="9998-12-31"
                value={route.date}
                onChange={(e) => {
                  if (e.target.value) choose({ date: e.target.value });
                }}
              />
            </label>
          </div>
          <div className="agenda-period-heading">
            <h2>
              {dayLabel(since)}
              {route.view === "week" && ` — ${dayLabel(until)}`}
            </h2>
            <div className="agenda-legend">
              <span className="agenda-kind work">
                <Icon name="check" size={16} />
                {tr("work")}
              </span>
              <span className="agenda-kind appointment">
                <Icon name="calendar" size={16} />
                {tr("appointment")}
              </span>
            </div>
          </div>
          <p role="status" className="agenda-notice">
            {notice || (read.loading ? tr("loading") : "")}
          </p>
          <ErrorMessage message={read.error} />
          {read.error && (
            <button className="secondary-button" onClick={read.reload}>
              {tr("retry")}
            </button>
          )}
          {read.data?.items.length === 0 && (
            <p className="agenda-empty">{tr("empty")}</p>
          )}
          <TimeGrid
            days={days}
            items={read.data?.items ?? []}
            onAdd={add}
            onOpen={setDetail}
            onDay={(date) => choose({ date, view: "day" })}
          />
        </div>
      </main>
      {detail && (
        <BlockDetail
          key={`${detail.series.id}:${detail.key}`}
          initial={detail}
          planned={planned.data}
          onClose={() => setDetail(undefined)}
          onEdit={(o) => {
            setDetail(undefined);
            setEditor({
              initial: { ...o, recurrence: o.series.recurrence },
              occurrence: o,
            });
          }}
          onChanged={read.reload}
          onPlanned={plannedDone}
          onBusy={onBusy}
        />
      )}
      {editor && (
        <EntryEditor
          {...editor}
          planned={editor.occurrence ? undefined : planned.data}
          onClose={() => setEditor(undefined)}
          onSaved={(date) => {
            dirty.current = false;
            setEditor(undefined);
            choose(
              {
                date,
                ...(!editor.occurrence && planned.data ? { task: null } : {}),
              },
              false,
            );
            setNotice(tr("saved"));
            read.reload();
          }}
          onDirty={onDirty}
          onBusy={onBusy}
        />
      )}
    </div>
  );
}
