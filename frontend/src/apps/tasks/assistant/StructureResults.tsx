import { useEffect, useState } from "react";
import { useApiAction, useApiResource } from "../../../platform/useApiResource";
import { Dialog, ErrorMessage } from "../../../shared/ui/Dialog";
import { Icon } from "../../../shared/ui/Icon";
import { SnippetText } from "../../../shared/ui/SnippetSummary";
import { taskAssistantApi as api } from "../api";
import { tr } from "../i18n";
import type { Workspace, Section, TaskQuery } from "../types";
import { EntityForm, TaskForm } from "./Editors";
import { TaskResults } from "./TaskResults";

export function StructureResults({
  workspaceId,
  initiallyArchived = false,
  initialOffset = 0,
}: {
  workspaceId?: string;
  initiallyArchived?: boolean;
  initialOffset?: number;
}) {
  const [spaceId, setSpaceId] = useState(workspaceId);
  const [archived, setArchived] = useState(initiallyArchived);
  const [offset, setOffset] = useState(initialOffset);
  const [revision, setRevision] = useState(0);
  const [tasks, setTasks] = useState<TaskQuery | null>(null);
  const [createTask, setCreateTask] = useState<{
    workspace: string;
    section?: string;
  } | null>(null);
  const [editor, setEditor] = useState<{
    kind: "workspace" | "section";
    item?: Workspace | Section;
    workspaceId?: string;
  } | null>(null);
  const [confirm, setConfirm] = useState<{
    kind: "workspace" | "section";
    item: Workspace | Section;
    workspaceId: string;
  } | null>(null);
  const action = useApiAction();
  const resource = useApiResource(
    (signal) => api.context(spaceId, archived, offset, signal),
    [spaceId, archived, offset, revision],
  );
  const refresh = () => setRevision((value) => value + 1);
  useEffect(() => {
    window.addEventListener("life-data-changed", refresh);
    return () => window.removeEventListener("life-data-changed", refresh);
  }, []);
  const data = resource.data;
  useEffect(() => {
    if (data && !resource.loading && offset > 0 && offset >= data.total)
      setOffset(
        Math.max(0, Math.ceil(data.total / data.limit) - 1) * data.limit,
      );
  }, [data, resource.loading, offset]);
  const locked = action.busy || resource.loading;
  if (tasks)
    return (
      <TaskResults
        key={JSON.stringify(tasks)}
        initial={[]}
        query={tasks}
        onBack={() => setTasks(null)}
      />
    );
  return (
    <div className="tasks-assistant-structure">
      <div className="tasks-assistant-toolbar">
        <button
          className="text-button"
          aria-pressed={!archived}
          disabled={locked}
          onClick={() => {
            setSpaceId(undefined);
            setArchived(false);
            setOffset(0);
          }}
        >
          {tr("assistant_active_spaces")}
        </button>
        <button
          className="text-button"
          aria-pressed={archived}
          disabled={locked}
          onClick={() => {
            setSpaceId(undefined);
            setArchived(true);
            setOffset(0);
          }}
        >
          {tr("archives")}
        </button>
        <button
          className="icon-button"
          aria-label={tr("assistant_refresh")}
          disabled={locked}
          onClick={refresh}
        >
          <Icon name="restore" />
        </button>
        <button
          className="text-button"
          disabled={locked}
          onClick={() => setEditor({ kind: "workspace" })}
        >
          <Icon name="plus" size={16} />
          {tr("create_workspace")}
        </button>
      </div>
      {resource.loading && <p role="status">{tr("assistant_loading")}</p>}
      <ErrorMessage message={resource.error || action.error} />
      {data && !data.workspaces.length && (
        <p className="tasks-assistant-empty">{tr("assistant_no_spaces")}</p>
      )}
      {data?.workspaces.map((space) => (
        <section key={space.id} className="tasks-assistant-space">
          <div className="tasks-assistant-toolbar">
            <Icon name="folder" />
            <strong>{space.name}</strong>
            {space.archived_at && (
              <span className="muted">{tr("archives")}</span>
            )}
          </div>
          {space.description && <SnippetText>{space.description}</SnippetText>}
          {space.parent_id && (
            <span className="muted small-text">{tr("assistant_subspace")}</span>
          )}
          <div className="tasks-assistant-toolbar">
            <button
              className="text-button"
              disabled={locked}
              onClick={() =>
                setTasks({
                  workspace_id: space.id,
                  archived: !!space.archived_at,
                  sort: "manual",
                })
              }
            >
              {tr("assistant_view_tasks")}
            </button>
            {!space.archived_at && (
              <>
                <button
                  className="text-button"
                  disabled={locked}
                  onClick={() => setCreateTask({ workspace: space.id })}
                >
                  {tr("assistant_add_task")}
                </button>
                <button
                  className="text-button"
                  disabled={locked}
                  onClick={() =>
                    setEditor({ kind: "section", workspaceId: space.id })
                  }
                >
                  {tr("assistant_add_section")}
                </button>
                <button
                  className="text-button"
                  disabled={locked}
                  onClick={() =>
                    setEditor({ kind: "workspace", workspaceId: space.id })
                  }
                >
                  {tr("assistant_add_subspace")}
                </button>
              </>
            )}
            <button
              className="text-button"
              disabled={locked}
              onClick={() => setEditor({ kind: "workspace", item: space })}
            >
              {tr("assistant_edit_workspace")}
            </button>
            <button
              className="text-button"
              disabled={locked}
              onClick={() =>
                setConfirm({
                  kind: "workspace",
                  item: space,
                  workspaceId: space.id,
                })
              }
            >
              {tr(space.archived_at ? "restore" : "archive")}
            </button>
          </div>
          <ul className="tasks-assistant-sections">
            {data.sections
              .filter((section) => section.workspace_id === space.id)
              .map((section) => (
                <li key={section.id}>
                  <div>
                    <strong>{section.name}</strong>
                    {section.archived_at && (
                      <span className="muted"> · {tr("archives")}</span>
                    )}
                  </div>
                  {section.description && (
                    <SnippetText>{section.description}</SnippetText>
                  )}
                  <div className="tasks-assistant-toolbar">
                    <button
                      className="text-button"
                      disabled={locked}
                      onClick={() =>
                        setTasks({
                          workspace_id: space.id,
                          section_id: section.id,
                          archived:
                            !!space.archived_at || !!section.archived_at,
                          sort: "manual",
                        })
                      }
                    >
                      {tr("assistant_view_tasks")}
                    </button>
                    {!space.archived_at && !section.archived_at && (
                      <button
                        className="text-button"
                        disabled={locked}
                        onClick={() =>
                          setCreateTask({
                            workspace: space.id,
                            section: section.id,
                          })
                        }
                      >
                        {tr("assistant_add_task")}
                      </button>
                    )}
                    <button
                      className="text-button"
                      disabled={locked || !!space.archived_at}
                      onClick={() =>
                        setEditor({
                          kind: "section",
                          item: section,
                          workspaceId: space.id,
                        })
                      }
                    >
                      {tr("assistant_edit_section")}
                    </button>
                    <button
                      className="text-button"
                      disabled={locked || !!space.archived_at}
                      onClick={() =>
                        setConfirm({
                          kind: "section",
                          item: section,
                          workspaceId: space.id,
                        })
                      }
                    >
                      {tr(section.archived_at ? "restore" : "archive")}
                    </button>
                  </div>
                </li>
              ))}
          </ul>
          <a
            className="text-button"
            href={`/tasks?space=${encodeURIComponent(space.id)}`}
          >
            {tr("assistant_open_workspace")}
          </a>
        </section>
      ))}
      {data && data.total > data.limit && (
        <div className="tasks-assistant-pagination">
          <span>
            {tr("assistant_results_range", {
              start: offset + 1,
              end: offset + data.workspaces.length,
              total: data.total,
            })}
          </span>
          <button
            className="text-button"
            disabled={locked || !offset}
            onClick={() => setOffset(Math.max(0, offset - data.limit))}
          >
            {tr("assistant_previous")}
          </button>
          <button
            className="text-button"
            disabled={locked || offset + data.workspaces.length >= data.total}
            onClick={() => setOffset(offset + data.limit)}
          >
            {tr("assistant_next")}
          </button>
        </div>
      )}
      {editor && (
        <EntityForm
          {...editor}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            refresh();
          }}
        />
      )}
      {createTask && (
        <TaskForm
          workspaceId={createTask.workspace}
          sectionId={createTask.section}
          onClose={() => setCreateTask(null)}
          onSaved={() => {
            setTasks({
              workspace_id: createTask.workspace,
              ...(createTask.section ? { section_id: createTask.section } : {}),
            });
            setCreateTask(null);
          }}
        />
      )}
      {confirm && (
        <Dialog
          title={tr("assistant_confirm_changes")}
          onClose={() => {
            if (!action.busy) setConfirm(null);
          }}
        >
          <div className="dialog-body stack-form">
            <strong>{confirm.item.name}</strong>
            <p>
              {tr(
                confirm.item.archived_at
                  ? "assistant_restore_explanation"
                  : "assistant_archive_explanation",
              )}
            </p>
            {confirm.kind === "workspace" && (
              <p className="muted">{tr("assistant_workspace_archive_rule")}</p>
            )}
            <ErrorMessage message={action.error} />
            <div className="dialog-actions">
              <button
                className="secondary-button"
                disabled={action.busy}
                onClick={() => setConfirm(null)}
              >
                {tr("cancel")}
              </button>
              <button
                className="primary-button"
                disabled={action.busy}
                onClick={() =>
                  void action.run(
                    () =>
                      api.saveEntity(
                        confirm.kind,
                        confirm.workspaceId,
                        confirm.item.id,
                        { archived: !confirm.item.archived_at },
                      ),
                    () => {
                      setConfirm(null);
                      refresh();
                    },
                  )
                }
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
