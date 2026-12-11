import { api } from "../../platform/api";
import type {
  AgendaSettings,
  Label,
  Page,
  Status,
  Section,
  Task,
  ViewSettings,
  Workspace,
  TaskQuery,
  TaskResultPage,
  TaskContext,
} from "./types";
import { localDate } from "./types";

export async function allTasks(
  workspaceId: string,
  view: ViewSettings,
  archived = false,
  signal?: AbortSignal,
  today = localDate(),
) {
  const params = new URLSearchParams({
    limit: "200",
    sort: view.sort,
    today,
    archived: String(archived),
  });
  if (workspaceId) params.set("workspace_id", workspaceId);
  if (!archived) {
    params.set("search", view.search);
    params.set("due", view.due);
    if (!view.show_completed) params.set("completed", "false");
    if (view.status_id) params.set("status_id", view.status_id);
    if (view.priority) params.set("priority", String(view.priority));
    if (view.label_id) params.set("label_id", view.label_id);
  }
  const items: Task[] = [];
  let total = 0;
  do {
    params.set("offset", String(items.length));
    const page = await api<Page<Task>>(
      `/tasks?${params}`,
      "GET",
      undefined,
      signal,
    );
    items.push(...page.items);
    total = page.total;
    if (!page.items.length) break;
  } while (items.length < total);
  return { items, total };
}

export const taskSettingsApi = {
  workspaces: (signal: AbortSignal) =>
    api<Workspace[]>("/workspaces", "GET", undefined, signal),
  view: (workspaceId: string, signal: AbortSignal) =>
    api<AgendaSettings | ViewSettings>(
      workspaceId ? `/workspaces/${workspaceId}/view` : "/agenda/view",
      "GET",
      undefined,
      signal,
    ),
  saveView: (workspaceId: string, value: AgendaSettings | ViewSettings) =>
    api<AgendaSettings | ViewSettings>(
      workspaceId ? `/workspaces/${workspaceId}/view` : "/agenda/view",
      "PUT",
      value,
    ),
  labels: (workspaceId: string, signal: AbortSignal) =>
    api<Label[]>(`/workspaces/${workspaceId}/labels`, "GET", undefined, signal),
  statuses: (workspaceId: string, signal: AbortSignal) =>
    api<Status[]>(
      `/workspaces/${workspaceId}/statuses`,
      "GET",
      undefined,
      signal,
    ),
};

function searchParams(values: Record<string, unknown>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value))
      value.forEach((item) => params.append(key, String(item)));
    else params.set(key, String(value));
  }
  return params;
}

export const taskAssistantApi = {
  get: (id: string, signal?: AbortSignal) =>
    api<Task>(`/tasks/${encodeURIComponent(id)}`, "GET", undefined, signal),
  list: (query: TaskQuery, offset = 0, limit = 20, signal?: AbortSignal) =>
    api<TaskResultPage>(
      `/tasks?${searchParams({ ...query, offset, limit })}`,
      "GET",
      undefined,
      signal,
    ),
  context: (
    workspaceId?: string,
    archived = false,
    offset = 0,
    signal?: AbortSignal,
  ) =>
    api<TaskContext>(
      `/tasks/context?${searchParams({ workspace_id: workspaceId, archived, offset, limit: 20 })}`,
      "GET",
      undefined,
      signal,
    ),
  saveTask: (id: string | undefined, payload: Record<string, unknown>) =>
    api<Task>(id ? `/tasks/${id}` : "/tasks", id ? "PATCH" : "POST", payload),
  transition: (
    task: Task,
    action: "complete" | "reopen" | "undo-complete" | "duplicate",
  ) =>
    api<Task>(`/tasks/${task.id}/${action}`, "POST", {
      expected_version: task.version,
    }),
  move: (task: Task, payload: Record<string, unknown>) =>
    api<Task>(`/tasks/${task.id}/move`, "POST", {
      ...payload,
      expected_version: task.version,
    }),
  bulk: (tasks: Task[], action: "complete" | "archive" | "restore") =>
    api<Task[]>("/tasks/bulk", "POST", {
      action,
      tasks: tasks.map((task) => ({
        id: task.id,
        expected_version: task.version,
      })),
    }),
  workspaces: (signal?: AbortSignal) =>
    api<Workspace[]>("/workspaces", "GET", undefined, signal),
  allWorkspaces: async (signal?: AbortSignal) => {
    const lists = await Promise.all(
      [false, true].map((archived) =>
        api<Workspace[]>(
          `/workspaces?archived=${archived}`,
          "GET",
          undefined,
          signal,
        ),
      ),
    );
    return [
      ...new Map(
        lists.flat().map((workspace) => [workspace.id, workspace]),
      ).values(),
    ];
  },
  saveEntity: (
    kind: "workspace" | "section",
    workspaceId: string | undefined,
    id: string | undefined,
    payload: Record<string, unknown>,
  ) =>
    api<Workspace | Section>(
      kind === "workspace"
        ? `/workspaces${id ? `/${id}` : ""}`
        : `/workspaces/${workspaceId}/sections${id ? `/${id}` : ""}`,
      id ? "PATCH" : "POST",
      payload,
    ),
};
