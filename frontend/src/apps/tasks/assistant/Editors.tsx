import { useEffect, useState, type FormEvent } from "react";
import { useApiAction, useApiResource } from "../../../platform/useApiResource";
import { useNavigationGuard } from "../../../platform/navigation";
import { Dialog, ErrorMessage } from "../../../shared/ui/Dialog";
import { taskAssistantApi as api } from "../api";
import { tr } from "../i18n";
import type { Task, Workspace, Section, Schedule } from "../types";
import { SchedulePicker } from "../components/SchedulePicker";
import { ColorPicker } from "../components/ColorPicker";
import { workspaceTree } from "../workspaceTree";
import { useScheduleRecognition } from "../scheduling";
import { ScheduleRecognition } from "../components/ScheduleRecognition";

function useEditorGuard(dirty: boolean, busy: boolean, close: () => void) {
  const permit = () => !busy && (!dirty || window.confirm(tr("discard_draft")));
  useNavigationGuard(permit);
  useEffect(() => {
    const unload = (event: BeforeUnloadEvent) => {
      if (dirty || busy) event.preventDefault();
    };
    window.addEventListener("beforeunload", unload);
    return () => window.removeEventListener("beforeunload", unload);
  }, [dirty, busy]);
  return () => {
    if (permit()) close();
  };
}

export function TaskForm({
  task,
  workspaceId,
  sectionId,
  moving = false,
  onClose,
  onSaved,
}: {
  task?: Task;
  workspaceId?: string;
  sectionId?: string | null;
  moving?: boolean;
  onClose: () => void;
  onSaved: (task: Task) => void;
}) {
  const [space, setSpace] = useState(task?.workspace_id ?? workspaceId ?? "");
  const [title, setTitle] = useState(task?.title ?? "");
  const [schedule, setSchedule] = useState<Schedule>({
    due_date: task?.due_date ?? null,
    recurrence: task?.recurrence ?? null,
  });
  const [dirty, setDirty] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const [labels, setLabels] = useState(task?.label_ids ?? []);
  const action = useApiAction();
  const close = useEditorGuard(dirty, action.busy, onClose);
  const spaces = useApiResource(api.workspaces, []);
  const metadata = useApiResource(
    (signal) =>
      space ? api.context(space, false, 0, signal) : Promise.resolve(null),
    [space],
  );
  const recognition = useScheduleRecognition(
    title,
    !moving && title !== task?.title,
  );
  const context = metadata.data;
  const current = context?.workspaces[0];
  const blocked =
    !!current?.archived_at ||
    !!task?.archived_at ||
    (!!task?.parent_archived && !moving);
  const sections = context?.sections.filter((s) => !s.archived_at) ?? [];
  const statuses = context?.statuses ?? [];
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!space || !context || blocked || scheduling) return;
    const form = new FormData(event.currentTarget);
    void action.run(async () => {
      if (moving && task)
        return api.move(task, {
          workspace_id: space,
          section_id: form.get("section_id") || null,
          status_id: form.get("status_id"),
          before_id: null,
        });
      const parsed = await recognition.resolve();
      if (parsed?.matched_text && !parsed.title.trim())
        throw new Error(tr("add_a_title_next_to_the_date_for_example_read"));
      const fields = {
        title: parsed?.matched_text ? parsed.title : title,
        description: String(form.get("description") ?? ""),
        priority: Number(form.get("priority")),
        section_id: form.get("section_id") || null,
        status_id: form.get("status_id"),
        label_ids: labels,
        ...(parsed?.matched_text
          ? { due_date: parsed.due_date, recurrence: parsed.recurrence }
          : schedule),
      };
      // Only send edited fields: preserve unseen values and recurrence counters.
      const changes = task
        ? Object.fromEntries(
            Object.entries(fields).filter(
              ([key, value]) =>
                JSON.stringify(value) !==
                JSON.stringify(task[key as keyof Task]),
            ),
          )
        : fields;
      return api.saveTask(task?.id, {
        ...changes,
        ...(task
          ? { expected_version: task.version }
          : { workspace_id: space }),
      });
    }, onSaved);
  }
  return (
    <Dialog
      title={tr(
        moving
          ? "move_task"
          : task
            ? "assistant_edit_task"
            : "assistant_add_task",
      )}
      onClose={close}
      wide
    >
      <form
        className="stack-form dialog-body tasks-assistant-form"
        onSubmit={submit}
        onChange={() => setDirty(true)}
        aria-busy={action.busy}
      >
        <fieldset disabled={action.busy} className="tasks-assistant-fields">
          <label>
            {tr("workspace")}
            <select
              value={space}
              disabled={!!task && !moving}
              required
              onChange={(e) => {
                setSpace(e.target.value);
                if (!task) setLabels([]);
              }}
            >
              <option value="">{tr("assistant_choose_workspace")}</option>
              {workspaceTree(spaces.data ?? []).map(({ space: item, path }) => (
                <option key={item.id} value={item.id}>
                  {path}
                </option>
              ))}
              {task &&
                !spaces.data?.some((w) => w.id === task.workspace_id) && (
                  <option value={task.workspace_id}>
                    {task.workspace_name || task.workspace_id}
                  </option>
                )}
            </select>
          </label>
          {!moving && (
            <>
              <label>
                {tr("title")}
                <input
                  required
                  maxLength={500}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <ScheduleRecognition recognition={recognition} />
              <label>
                {tr("description")}
                <textarea
                  name="description"
                  rows={4}
                  maxLength={20000}
                  defaultValue={task?.description ?? ""}
                />
              </label>
              <SchedulePicker
                value={recognition.suggestion ?? schedule}
                completed={task?.recurrence_completed ?? 0}
                allowNextOccurrence={!task?.completed_at}
                onChange={(value) => {
                  setSchedule(value);
                  setDirty(true);
                  recognition.dismiss();
                }}
                onEditingChange={setScheduling}
              />
              <label>
                {tr("priority")}
                <select name="priority" defaultValue={task?.priority ?? 4}>
                  {(
                    ["p1_urgent", "p2_high", "p3_normal", "p4_none"] as const
                  ).map((key, i) => (
                    <option value={i + 1} key={key}>
                      {tr(key)}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <div className="form-grid" key={`${space}:${!!context}`}>
            <label>
              {tr("section")}
              <select
                name="section_id"
                disabled={metadata.loading}
                defaultValue={
                  space === task?.workspace_id
                    ? (task.section_id ?? "")
                    : space === workspaceId
                      ? (sectionId ?? "")
                      : ""
                }
              >
                <option value="">{tr("no_section")}</option>
                {sections.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {tr("status")}
              <select
                name="status_id"
                required
                disabled={metadata.loading}
                defaultValue={
                  space === task?.workspace_id
                    ? task.status_id
                    : statuses.find(
                        (status) =>
                          status.is_completed ===
                          (moving && !!task?.completed_at),
                      )?.id
                }
              >
                {statuses
                  .filter(
                    (s) => !moving || s.is_completed === !!task?.completed_at,
                  )
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          {!moving && !!context?.labels.length && (
            <fieldset className="label-fieldset">
              <legend>{tr("labels")}</legend>
              <div className="label-picker">
                {context.labels.map((label) => (
                  <label key={label.id} className="label-choice">
                    <input
                      type="checkbox"
                      checked={labels.includes(label.id)}
                      onChange={(e) =>
                        setLabels(
                          e.target.checked
                            ? [...labels, label.id]
                            : labels.filter((id) => id !== label.id),
                        )
                      }
                    />
                    {label.name}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </fieldset>
        {(spaces.loading || metadata.loading) && (
          <p role="status">{tr("assistant_loading")}</p>
        )}
        <ErrorMessage
          message={action.error || spaces.error || metadata.error}
        />
        {(spaces.error || metadata.error) && (
          <button
            type="button"
            className="text-button"
            onClick={() => {
              spaces.reload();
              metadata.reload();
            }}
          >
            {tr("retry")}
          </button>
        )}
        {blocked && <p role="status">{tr("assistant_parent_archived")}</p>}
        <div className="dialog-actions">
          <button
            type="button"
            className="secondary-button"
            onClick={close}
            disabled={action.busy}
          >
            {tr("cancel")}
          </button>
          <button
            className="primary-button"
            disabled={
              action.busy ||
              metadata.loading ||
              !context ||
              blocked ||
              scheduling
            }
          >
            {tr("save")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export function EntityForm({
  kind,
  item,
  workspaceId,
  onClose,
  onSaved,
}: {
  kind: "workspace" | "section";
  item?: Workspace | Section;
  workspaceId?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [color, setColor] = useState(item?.color ?? "#748b79");
  const [dirty, setDirty] = useState(false);
  const action = useApiAction();
  const close = useEditorGuard(dirty, action.busy, onClose);
  const spaces = useApiResource(api.allWorkspaces, []);
  const initialParent =
    item && "parent_id" in item ? item.parent_id : workspaceId;
  const [parent, setParent] = useState(initialParent ?? "");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const payload: Record<string, unknown> = {
      name: values.get("name"),
      description: values.get("description"),
      color,
    };
    if (kind === "workspace") payload.parent_id = parent || null;
    else payload.visibility = values.get("visibility");
    void action.run(
      () =>
        api.saveEntity(
          kind,
          workspaceId,
          item?.id,
          item
            ? Object.fromEntries(
                Object.entries(payload).filter(
                  ([key, value]) => value !== item[key as keyof typeof item],
                ),
              )
            : payload,
        ),
      onSaved,
    );
  }
  return (
    <Dialog
      title={tr(
        kind === "workspace"
          ? item
            ? "assistant_edit_workspace"
            : "create_a_workspace"
          : item
            ? "assistant_edit_section"
            : "assistant_add_section",
      )}
      onClose={close}
    >
      <form
        className="stack-form dialog-body tasks-assistant-form"
        onSubmit={submit}
        onChange={() => setDirty(true)}
      >
        <fieldset disabled={action.busy} className="tasks-assistant-fields">
          <label>
            {tr("name")}
            <input
              name="name"
              required
              maxLength={120}
              defaultValue={item?.name ?? ""}
            />
          </label>
          <label>
            {tr("description")}
            <textarea
              name="description"
              rows={3}
              maxLength={20000}
              defaultValue={item?.description ?? ""}
            />
          </label>
          {kind === "workspace" ? (
            <label>
              {tr("assistant_parent_workspace")}
              <select
                name="parent_id"
                value={parent}
                onChange={(event) => setParent(event.target.value)}
                disabled={spaces.loading}
              >
                <option value="">{tr("assistant_root")}</option>
                {workspaceTree(spaces.data ?? [])
                  .filter(({ space }) => space.id !== item?.id)
                  .map(({ space, path }) => (
                    <option
                      value={space.id}
                      key={space.id}
                      disabled={
                        !!space.archived_at && space.id !== initialParent
                      }
                    >
                      {path}
                    </option>
                  ))}
              </select>
            </label>
          ) : (
            <label>
              {tr("show_in")}
              <select
                name="visibility"
                defaultValue={
                  item && "visibility" in item ? item.visibility : "both"
                }
              >
                <option value="both">{tr("list_and_board")}</option>
                <option value="list">{tr("list_only")}</option>
                <option value="board">{tr("board_only")}</option>
              </select>
            </label>
          )}
          <ColorPicker
            value={color}
            onChange={(value) => {
              setColor(value);
              setDirty(true);
            }}
          />
        </fieldset>
        <ErrorMessage message={action.error || spaces.error} />
        <div className="dialog-actions">
          <button
            className="secondary-button"
            type="button"
            onClick={close}
            disabled={action.busy}
          >
            {tr("cancel")}
          </button>
          <button
            className="primary-button"
            disabled={
              action.busy ||
              (kind === "workspace" && (spaces.loading || !!spaces.error))
            }
          >
            {tr("save")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
