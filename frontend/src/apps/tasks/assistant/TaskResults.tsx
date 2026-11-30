import { useEffect, useRef, useState } from "react";
import { ApiError } from "../../../platform/api";
import { useApiAction, useApiResource } from "../../../platform/useApiResource";
import { date } from "../../../platform/assistant/snippets";
import { Dialog, ErrorMessage } from "../../../shared/ui/Dialog";
import { Icon } from "../../../shared/ui/Icon";
import { SnippetText } from "../../../shared/ui/SnippetSummary";
import { taskAssistantApi as api } from "../api";
import { tr } from "../i18n";
import type { Task, TaskQuery } from "../types";
import { TaskForm } from "./Editors";

export function TaskResults({
  initial,
  initialTotal,
  query,
  offset: start = 0,
  onBack,
}: {
  initial: Task[];
  initialTotal?: number;
  query?: TaskQuery | null;
  offset?: number;
  onBack?: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [created, setCreated] = useState<Task[]>([]);
  const references = [
    ...new Map(
      [...initial, ...created].map((task) => [task.id, task]),
    ).values(),
  ];
  function retainCreated(task: Task) {
    if (!query && !references.some((item) => item.id === task.id))
      setCreated((items) => [...items, task]);
  }
  const [offset, setOffset] = useState(start);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [editor, setEditor] = useState<{
    task?: Task;
    moving?: boolean;
  } | null>(null);
  const [confirmation, setConfirmation] = useState<{
    tasks: Task[];
    action: "complete" | "archive" | "restore";
  } | null>(null);
  const [undo, setUndo] = useState<Task | null>(null);
  const [notice, setNotice] = useState("");
  const [conflict, setConflict] = useState(false);
  const action = useApiAction();
  const key = JSON.stringify(query ?? references.map((task) => task.id));
  const resource = useApiResource(
    async (signal) => {
      if (query) return api.list(query, offset, 20, signal);
      const ids = references.slice(offset, offset + 20).map((task) => task.id);
      if (!ids.length)
        return { items: [], total: references.length, offset, limit: 20 };
      const page = await api.list(
        { ids, include_archived: true },
        0,
        20,
        signal,
      );
      return {
        ...page,
        items: ids.flatMap((id) => page.items.filter((t) => t.id === id)),
        total: references.length,
        offset,
      };
    },
    [key, offset, revision],
  );
  const rows = resource.data?.items ?? references.slice(offset, offset + 20);
  const total = resource.data?.total ?? initialTotal ?? references.length;
  // The receipt is historical; compare the exact original page to the live API data.
  const snapshotChanged =
    (initialTotal !== undefined || initial.length > 0) &&
    !!resource.data &&
    !resource.loading &&
    offset === start &&
    ((initialTotal !== undefined && resource.data.total !== initialTotal) ||
      JSON.stringify(
        resource.data.items.map((task) => [task.id, task.version]),
      ) !==
        JSON.stringify(
          initial.slice(0, 20).map((task) => [task.id, task.version]),
        ));
  const refresh = () => setRevision((value) => value + 1);
  useEffect(() => {
    window.addEventListener("life-data-changed", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("life-data-changed", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  useEffect(() => {
    setSelected([]);
    const viewport = root.current?.closest(".assistant-snippet-body");
    if (viewport) viewport.scrollTop = 0;
  }, [offset, key]);
  useEffect(() => {
    if (resource.data && !resource.loading && offset > 0 && offset >= total)
      setOffset(Math.max(0, Math.ceil(total / 20) - 1) * 20);
  }, [resource.data, resource.loading, offset, total]);
  const locked = action.busy || resource.loading || !!resource.error;
  const chosen = rows.filter(
    (task) => selected.includes(task.id) && !task.parent_archived,
  );
  function mutate(operation: () => Promise<Task>, undoable = false) {
    setConflict(false);
    void action.run(
      async () => {
        try {
          return await operation();
        } catch (error) {
          if (
            error instanceof ApiError &&
            (error.status === 409 || error.status === 0)
          ) {
            setConflict(true);
            refresh();
          }
          throw error;
        }
      },
      (result) => {
        retainCreated(result);
        setNotice(
          undoable && result.recurrence && !result.completed_at
            ? tr("assistant_next_occurrence", { date: date(result.due_date) })
            : tr("changes_saved"),
        );
        setUndo(undoable ? result : null);
        refresh();
      },
    );
  }
  function confirm() {
    if (!confirmation) return;
    void action.run(
      async () => {
        try {
          return await api.bulk(confirmation.tasks, confirmation.action);
        } catch (error) {
          refresh();
          throw error;
        }
      },
      () => {
        setConfirmation(null);
        setSelected([]);
        setUndo(null);
        setNotice(tr("changes_saved"));
        refresh();
      },
    );
  }
  return (
    <div
      ref={root}
      className="tasks-assistant-results"
      aria-busy={action.busy || resource.loading}
    >
      <div className="tasks-assistant-toolbar">
        {onBack && (
          <button className="text-button" onClick={onBack}>
            {tr("assistant_back_spaces")}
          </button>
        )}
        <span className="muted small-text">
          {query?.due === "today" || query?.due === "overdue"
            ? `${tr(query.due)}${query.today ? ` · ${date(query.today)}` : ""}`
            : query?.due_start && query.due_end
              ? `${date(query.due_start)} – ${date(query.due_end)}`
              : tr("assistant_live_tasks")}
          {snapshotChanged && (
            <span role="status"> · {tr("assistant_updated_since_answer")}</span>
          )}
        </span>
        <button
          className="icon-button"
          disabled={action.busy || resource.loading}
          aria-label={tr("assistant_refresh")}
          title={tr("assistant_refresh")}
          onClick={refresh}
        >
          <Icon name="restore" />
        </button>
        <button
          className="icon-button"
          aria-label={tr("assistant_add_task")}
          title={tr("assistant_add_task")}
          disabled={locked}
          onClick={() => setEditor({})}
        >
          <Icon name="plus" size={16} />
        </button>
      </div>
      {resource.loading && (
        <p role="status" className="muted small-text">
          {tr("assistant_loading")}
        </p>
      )}
      <ErrorMessage message={resource.error || action.error} />
      {conflict && (
        <p role="status" className="muted">
          {tr("assistant_conflict")}
        </p>
      )}
      {!!notice && (
        <div className="tasks-assistant-notice" role="status">
          <span>{notice}</span>
          {undo && (
            <button
              className="text-button"
              disabled={locked}
              onClick={() =>
                mutate(() => api.transition(undo, "undo-complete"))
              }
            >
              {tr("assistant_undo")}
            </button>
          )}
        </div>
      )}
      {!rows.length && !resource.loading && !resource.error && (
        <p className="tasks-assistant-empty">{tr("assistant_no_tasks")}</p>
      )}
      {!!chosen.length && (
        <div className="tasks-assistant-selection">
          <span>{tr("assistant_selected", { count: chosen.length })}</span>
          {chosen.every((t) => !t.archived_at && !t.completed_at) && (
            <button
              className="text-button"
              disabled={locked}
              onClick={() =>
                setConfirmation({ tasks: chosen, action: "complete" })
              }
            >
              {tr("assistant_complete_selection")}
            </button>
          )}
          {chosen.every((t) => !t.archived_at) && (
            <button
              className="text-button"
              disabled={locked}
              onClick={() =>
                setConfirmation({ tasks: chosen, action: "archive" })
              }
            >
              {tr("archive")}
            </button>
          )}
          {chosen.every((t) => !!t.archived_at) && (
            <button
              className="text-button"
              disabled={locked}
              onClick={() =>
                setConfirmation({ tasks: chosen, action: "restore" })
              }
            >
              {tr("restore")}
            </button>
          )}
          <button
            className="text-button"
            disabled={locked}
            onClick={() => setSelected([])}
          >
            {tr("cancel")}
          </button>
        </div>
      )}
      <ul className="tasks-assistant-list">
        {rows.map((task) => (
          <li
            key={task.id}
            className={task.completed_at ? "is-complete" : undefined}
            data-task-id={task.id}
          >
            <button
              type="button"
              className="tasks-assistant-check"
              disabled={locked || !!task.archived_at || !!task.parent_archived}
              aria-label={tr(
                task.completed_at
                  ? "assistant_reopen_named"
                  : "assistant_complete_named",
                { title: task.title },
              )}
              onClick={(event) => {
                if (event.detail <= 1)
                  mutate(
                    () =>
                      api.transition(
                        task,
                        task.completed_at ? "reopen" : "complete",
                      ),
                    !task.completed_at,
                  );
              }}
            >
              <span>
                {task.completed_at && <Icon name="check" size={15} />}
              </span>
            </button>
            <div className="tasks-assistant-task-content">
              <button
                className="tasks-assistant-title"
                disabled={
                  locked || !!task.archived_at || !!task.parent_archived
                }
                onClick={() => setEditor({ task })}
              >
                {task.title}
              </button>
              <span className="tasks-assistant-meta">
                {[
                  task.workspace_name,
                  task.section_name,
                  date(task.due_date),
                  task.priority < 4 ? `P${task.priority}` : "",
                  task.recurrence ? tr("assistant_recurring") : "",
                  task.archived_at ? tr("archive") : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              {task.parent_archived && (
                <span className="tasks-assistant-meta">
                  {tr("assistant_parent_archived")}
                </span>
              )}
              <details className="tasks-assistant-actions">
                <summary
                  aria-label={tr("assistant_task_actions", {
                    title: task.title,
                  })}
                >
                  <Icon name="more" />
                </summary>
                {task.description && (
                  <SnippetText>{task.description}</SnippetText>
                )}
                <div className="tasks-assistant-toolbar">
                  <label className="tasks-assistant-select">
                    <input
                      type="checkbox"
                      checked={selected.includes(task.id)}
                      disabled={locked || !!task.parent_archived}
                      onChange={(e) =>
                        setSelected(
                          e.target.checked
                            ? [...selected, task.id]
                            : selected.filter((id) => id !== task.id),
                        )
                      }
                    />
                    {tr("assistant_select")}
                  </label>
                  {!task.archived_at && !task.parent_archived && (
                    <>
                      <button
                        className="text-button"
                        disabled={locked}
                        onClick={() => setEditor({ task })}
                      >
                        {tr("assistant_edit_task")}
                      </button>
                      <button
                        className="text-button"
                        disabled={locked}
                        onClick={() => setEditor({ task, moving: true })}
                      >
                        {tr("move_task")}
                      </button>
                      <button
                        className="text-button"
                        disabled={locked}
                        onClick={() =>
                          mutate(() => api.transition(task, "duplicate"))
                        }
                      >
                        {tr("duplicate")}
                      </button>
                    </>
                  )}
                  {!task.parent_archived && (
                    <button
                      className="text-button"
                      disabled={locked}
                      onClick={() =>
                        setConfirmation({
                          tasks: [task],
                          action: task.archived_at ? "restore" : "archive",
                        })
                      }
                    >
                      {tr(task.archived_at ? "restore" : "archive")}
                    </button>
                  )}
                  <a
                    className="text-button"
                    href={`/tasks?space=${encodeURIComponent(task.workspace_id)}`}
                  >
                    {tr("assistant_open_workspace")}
                  </a>
                </div>
              </details>
            </div>
          </li>
        ))}
      </ul>
      {(total > 20 || offset > 0) && (
        <div className="tasks-assistant-pagination">
          <span>
            {tr("assistant_results_range", {
              start: rows.length ? offset + 1 : 0,
              end: rows.length ? offset + rows.length : 0,
              total,
            })}
          </span>
          <button
            className="text-button"
            disabled={locked || offset === 0}
            onClick={() => setOffset(Math.max(0, offset - 20))}
          >
            {tr("assistant_previous")}
          </button>
          <button
            className="text-button"
            disabled={locked || offset + rows.length >= total}
            onClick={() => setOffset(offset + 20)}
          >
            {tr("assistant_next")}
          </button>
        </div>
      )}
      {editor && (
        <TaskForm
          task={editor.task}
          moving={editor.moving}
          workspaceId={query?.workspace_id ?? initial[0]?.workspace_id}
          sectionId={query?.section_id}
          onClose={() => setEditor(null)}
          onSaved={(task) => {
            retainCreated(task);
            setEditor(null);
            setNotice(tr("changes_saved"));
            refresh();
          }}
        />
      )}
      {confirmation && (
        <Dialog
          title={tr("assistant_confirm_changes")}
          onClose={() => {
            if (!action.busy) setConfirmation(null);
          }}
        >
          <div className="dialog-body stack-form">
            <p>
              {tr(
                confirmation.action === "archive"
                  ? "assistant_archive_explanation"
                  : confirmation.action === "restore"
                    ? "assistant_restore_explanation"
                    : "assistant_complete_explanation",
              )}
            </p>
            <ul>
              {confirmation.tasks.map((task) => (
                <li key={task.id}>{task.title}</li>
              ))}
            </ul>
            <ErrorMessage message={action.error} />
            <div className="dialog-actions">
              <button
                className="secondary-button"
                disabled={action.busy}
                onClick={() => setConfirmation(null)}
              >
                {tr("cancel")}
              </button>
              <button
                className="primary-button"
                disabled={action.busy}
                onClick={confirm}
              >
                {tr("assistant_confirm")}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}
