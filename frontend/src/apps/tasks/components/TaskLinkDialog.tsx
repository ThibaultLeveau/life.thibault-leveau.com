import { useEffect, useState } from "react";
import { useApiResource } from "../../../platform/useApiResource";
import { Dialog, ErrorMessage } from "../../../shared/ui/Dialog";
import { taskAssistantApi } from "../api";
import { tr } from "../i18n";
import { useTaskSync } from "../useTaskSync";
import { TaskEditor } from "./TaskEditor";
import { MoveDialog } from "./MoveDialog";

export function TaskLinkDialog({ id }: { id: string }) {
  const sync = useTaskSync();
  const read = useApiResource(
    (signal) => taskAssistantApi.get(id, signal),
    [id],
  );
  const [closed, setClosed] = useState(false),
    [moving, setMoving] = useState(false);
  const task = read.data;
  const workspace = sync.data?.workspaces.find(
    (w) => w.id === task?.workspace_id,
  );
  useEffect(() => {
    if (task && sync.data) void sync.ensureSpace(task.workspace_id);
  }, [task?.workspace_id, !!sync.data]);
  const close = () => {
    setClosed(true);
    const url = new URL(location.href);
    url.searchParams.delete("task");
    history.replaceState(history.state, "", url.pathname + url.search);
  };
  if (closed) return null;
  if (!task || !workspace || !sync.data?.views[workspace.id])
    return (
      <Dialog title={tr("task_details")} onClose={close}>
        <div className="dialog-body">
          <ErrorMessage message={read.error} />
          <p role="status">{read.error ? "" : tr("loading_task_details")}</p>
          <button
            className="secondary-button"
            onClick={() => {
              read.reload();
              if (task) void sync.ensureSpace(task.workspace_id);
            }}
          >
            {tr("retry_task_details")}
          </button>
        </div>
      </Dialog>
    );
  if (moving)
    return (
      <MoveDialog
        task={task}
        workspaces={sync.data.workspaces.filter((w) => !w.archived_at)}
        onClose={close}
        onSaved={close}
      />
    );
  return (
    <TaskEditor
      task={task}
      workspace={workspace}
      sections={sync.data.sections.filter(
        (s) => s.workspace_id === workspace.id,
      )}
      statuses={sync.data.statuses.filter(
        (s) => s.workspace_id === workspace.id,
      )}
      labels={sync.data.labels.filter((l) => l.workspace_id === workspace.id)}
      onClose={close}
      onSaved={close}
      onMove={() => setMoving(true)}
    />
  );
}
