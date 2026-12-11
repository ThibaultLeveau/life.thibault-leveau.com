import { useEffect, useRef, useState } from "react";
import { navigateLocation } from "../../../platform/navigation";
import { useApiAction, useApiResource } from "../../../platform/useApiResource";
import { Dialog, ErrorMessage } from "../../../shared/ui/Dialog";
import { Icon } from "../../../shared/ui/Icon";
import { agendaApi } from "../api";
import { clock, dayLabel, tr } from "../i18n";
import type { Occurrence, Resource } from "../types";

export function BlockDetail({
  initial,
  planned,
  onClose,
  onEdit,
  onChanged,
  onPlanned,
  onBusy,
}: {
  initial: Occurrence;
  planned?: Resource;
  onClose: () => void;
  onEdit: (o: Occurrence) => void;
  onChanged: () => void;
  onPlanned: () => void;
  onBusy: (v: boolean) => void;
}) {
  const read = useApiResource(
    (signal) => agendaApi.occurrence(initial, signal),
    [initial.series.id, initial.key],
  );
  const reload = useRef(read.reload);
  reload.current = read.reload;
  useEffect(() => {
    const refresh = () => reload.current();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);
  const [current, setCurrent] = useState(initial);
  const [scope, setScope] = useState<"occurrence" | "series">(
    initial.series.recurrence || initial.exception ? "occurrence" : "series",
  );
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const action = useApiAction();
  useEffect(() => {
    if (read.data) setCurrent(read.data);
  }, [read.data]);
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search);
      setOffset(0);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => {
    onBusy(action.busy);
    return () => onBusy(false);
  }, [action.busy, onBusy]);
  const busy = action.busy || read.loading;
  const changed = (next: Occurrence) => {
    setCurrent(next);
    onChanged();
  };
  const ids = current.assignments.map((a) => a.task_id);
  return (
    <Dialog
      title={current.title}
      onClose={() => {
        if (!action.busy) onClose();
      }}
      initialFocus="close"
    >
      <div className="dialog-body agenda-detail">
        <span className={`agenda-kind ${current.kind}`}>
          <Icon name={current.kind === "work" ? "check" : "calendar"} />
          {tr(current.kind)}
        </span>
        <p className="agenda-detail-time">
          {dayLabel(current.date)}
          <br />
          <strong>
            {clock(current.start_time)} – {clock(current.end_time)}
          </strong>{" "}
          · {current.timezone}
        </p>
        {current.series.recurrence && (
          <p className="muted">
            {tr(current.series.recurrence.frequency)} ·{" "}
            {current.exception ? tr("exception") : tr("scope_hint")}
          </p>
        )}
        <ErrorMessage message={read.error || action.error} />
        {(read.error || action.error) && (
          <button
            className="secondary-button"
            disabled={action.busy}
            onClick={read.reload}
          >
            {tr("refresh")}
          </button>
        )}
        <p role="status">{notice}</p>
        <div className="agenda-detail-actions">
          <button
            className="secondary-button"
            disabled={busy || !!read.error}
            onClick={() => onEdit(current)}
          >
            <Icon name="edit" />
            {tr("edit")}
          </button>
          <button
            className="text-button danger"
            disabled={busy}
            onClick={() => setDeleting(!deleting)}
          >
            <Icon name="trash" />
            {tr("delete")}
          </button>
        </div>
        {deleting && (
          <div className="agenda-callout entity-form">
            <p>{tr("delete_confirm")}</p>
            {(current.series.recurrence || current.exception) && (
              <label>
                {tr("scope")}
                <select
                  value={scope}
                  onChange={(e) => setScope(e.target.value as typeof scope)}
                  disabled={busy}
                >
                  <option value="occurrence">{tr("occurrence")}</option>
                  <option value="series">{tr("series")}</option>
                </select>
              </label>
            )}
            <div className="dialog-actions">
              <button
                className="secondary-button"
                disabled={busy}
                onClick={() => setDeleting(false)}
              >
                {tr("cancel")}
              </button>
              <button
                className="secondary-button danger"
                disabled={busy}
                onClick={() =>
                  void action.run(
                    () => agendaApi.remove(current, scope),
                    () => {
                      onChanged();
                      onClose();
                    },
                  )
                }
              >
                {tr("delete")}
              </button>
            </div>
          </div>
        )}
        {current.kind === "work" && (
          <section className="agenda-assigned">
            <h3>{tr("assigned")}</h3>
            <p className="muted small-text">{tr("assignments_hint")}</p>
            {planned && !ids.includes(planned.id) && (
              <button
                className="primary-button"
                disabled={busy || planned.archived}
                onClick={() =>
                  void action.run(
                    () => agendaApi.assign(current, [...ids, planned.id]),
                    (next) => {
                      changed(next);
                      onPlanned();
                      setNotice(tr("planned"));
                    },
                  )
                }
              >
                {tr("assign_this")}
              </button>
            )}
            {!ids.length && <p className="muted">{tr("no_tasks")}</p>}
            <ul className="agenda-task-list">
              {current.assignments.map((a) => (
                <li key={a.task_id}>
                  {a.resource ? (
                    <>
                      <button
                        className="icon-button"
                        disabled={
                          busy || a.resource.completed || a.resource.archived
                        }
                        aria-label={`${tr(a.resource.completed ? "completed" : "complete")} ${a.resource.title}`}
                        onClick={() =>
                          void action.run(
                            () => agendaApi.complete(current, a.resource!),
                            (next) => {
                              changed(next);
                              setNotice(
                                tr(
                                  a.resource!.completion_advances &&
                                    next.assignments.some(
                                      (link) =>
                                        link.task_id === a.task_id &&
                                        link.resource &&
                                        !link.resource.completed,
                                    )
                                    ? "recurring_completed"
                                    : "done_notice",
                                ),
                              );
                            },
                          )
                        }
                      >
                        <span className="agenda-task-check" aria-hidden="true">
                          {a.resource.completed && (
                            <Icon name="check" size={16} />
                          )}
                        </span>
                      </button>
                      <div className="agenda-task-text">
                        <a
                          href={a.resource.href}
                          aria-label={`${tr("open")} : ${a.resource.title}`}
                          onClick={(e) => {
                            if (!e.metaKey && !e.ctrlKey) {
                              e.preventDefault();
                              navigateLocation(a.resource!.href);
                            }
                          }}
                        >
                          {a.resource.title}
                        </a>
                        <small>
                          {a.resource.context}
                          {a.resource.archived ? ` · ${tr("archived")}` : ""}
                        </small>
                      </div>
                    </>
                  ) : (
                    <p>
                      {tr(
                        a.state === "unavailable" ? "unavailable" : "missing",
                      )}
                    </p>
                  )}
                  <button
                    className="icon-button"
                    aria-label={`${tr("remove")} ${a.resource?.title ?? tr("missing")}`}
                    disabled={busy}
                    onClick={() =>
                      void action.run(
                        () =>
                          agendaApi.assign(
                            current,
                            ids.filter((id) => id !== a.task_id),
                          ),
                        changed,
                      )
                    }
                  >
                    <Icon name="x" />
                  </button>
                </li>
              ))}
            </ul>
            <TaskSearch
              query={query}
              search={search}
              setSearch={setSearch}
              offset={offset}
              setOffset={setOffset}
              assigned={ids}
              busy={busy}
              onAssign={(task) =>
                void action.run(
                  () => agendaApi.assign(current, [...ids, task.id]),
                  changed,
                )
              }
            />
          </section>
        )}
      </div>
    </Dialog>
  );
}

function TaskSearch({
  query,
  search,
  setSearch,
  offset,
  setOffset,
  assigned,
  busy,
  onAssign,
}: {
  query: string;
  search: string;
  setSearch: (q: string) => void;
  offset: number;
  setOffset: (o: number) => void;
  assigned: string[];
  busy: boolean;
  onAssign: (task: Resource) => void;
}) {
  const result = useApiResource(
    (signal) => agendaApi.search(query, offset, signal),
    [query, offset],
  );
  return (
    <div className="agenda-task-search entity-form">
      <label>
        {tr("search")}
        <input
          type="search"
          value={search}
          maxLength={200}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      <ErrorMessage message={result.error} />
      {result.error && (
        <button className="text-button" onClick={result.reload}>
          {tr("retry")}
        </button>
      )}
      {result.loading && <p role="status">{tr("loading")}</p>}
      {result.data?.total === 0 && <p>{tr("search_empty")}</p>}
      <ul className="agenda-task-list">
        {result.data?.items
          .filter((t) => !assigned.includes(t.id))
          .map((task) => (
            <li key={task.id}>
              <div className="agenda-task-text">
                <strong>{task.title}</strong>
                <small>
                  {task.context}
                  {task.completed ? ` · ${tr("completed")}` : ""}
                </small>
              </div>
              <button
                className="secondary-button"
                disabled={busy || assigned.length >= 100}
                onClick={() => onAssign(task)}
                aria-label={`${tr("assign")} ${task.title}`}
              >
                <Icon name="plus" />
                {tr("assign")}
              </button>
            </li>
          ))}
      </ul>
      <div className="agenda-search-pages">
        {offset > 0 && (
          <button
            className="text-button"
            onClick={() => setOffset(Math.max(0, offset - 30))}
          >
            {tr("back")}
          </button>
        )}
        {result.data && offset + 30 < result.data.total && (
          <button
            className="text-button"
            onClick={() => setOffset(offset + 30)}
          >
            {tr("more")}
          </button>
        )}
      </div>
    </div>
  );
}
