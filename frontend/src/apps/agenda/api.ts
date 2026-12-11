import { api } from "../../platform/api";
import type {
  Calendar,
  Entry,
  EntryFields,
  Fields,
  Occurrence,
  Resource,
  ResourcePage,
} from "./types";

const root = (o: Occurrence) =>
  `/agenda/entries/${o.series.id}/occurrences/${o.key}`;
export const agendaApi = {
  calendar: (since: string, until: string, signal?: AbortSignal) =>
    api<Calendar>(
      `/agenda/occurrences?${new URLSearchParams({ since, until })}`,
      "GET",
      undefined,
      signal,
    ),
  create: (id: string, value: EntryFields, taskIds: string[]) =>
    api<Entry>("/agenda/entries", "POST", { ...value, id, task_ids: taskIds }),
  update: (entry: Entry, value: EntryFields) =>
    api<Entry>(`/agenda/entries/${entry.id}`, "PUT", {
      ...value,
      expected_version: entry.version,
    }),
  editOccurrence: (o: Occurrence, value: Fields) =>
    api<Occurrence>(root(o), "PUT", {
      ...value,
      expected_version: o.series.version,
    }),
  occurrence: (o: Occurrence, signal?: AbortSignal) =>
    api<Occurrence>(root(o), "GET", undefined, signal),
  remove: (o: Occurrence, scope: "occurrence" | "series") =>
    api(
      scope === "series" ? `/agenda/entries/${o.series.id}` : root(o),
      "DELETE",
      { expected_version: o.series.version },
    ),
  assign: (o: Occurrence, taskIds: string[]) =>
    api<Occurrence>(root(o) + "/assignments", "PUT", {
      expected_version: o.series.version,
      task_ids: taskIds,
    }),
  complete: (o: Occurrence, task: Resource) =>
    api<Occurrence>(`${root(o)}/assignments/${task.id}/complete`, "POST", {
      expected_version: o.series.version,
      task_version: task.version,
    }),
  search: (q: string, offset: number, signal?: AbortSignal) =>
    api<ResourcePage>(
      `/agenda/task-options?${new URLSearchParams({ q, offset: String(offset) })}`,
      "GET",
      undefined,
      signal,
    ),
  task: (id: string, signal?: AbortSignal) =>
    api<Resource>(
      `/agenda/task-options/${encodeURIComponent(id)}`,
      "GET",
      undefined,
      signal,
    ),
};
