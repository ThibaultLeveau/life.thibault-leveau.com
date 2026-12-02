import { api } from "../../platform/api";
import type {
  NotePage,
  NotesState,
  PageFields,
  PageSummary,
  Preferences,
  Revision,
  Template,
} from "./types";
const call = <T>(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
) => api<T>(`/notes${path}`, method, body, signal, false);
export const notesApi = {
  state: (signal?: AbortSignal) =>
    call<NotesState>("/state", "GET", undefined, signal),
  page: (id: string, signal?: AbortSignal) =>
    call<NotePage>(`/pages/${id}`, "GET", undefined, signal),
  create: (
    fields: PageFields,
    parent_id: string | null = null,
    id = crypto.randomUUID(),
  ) => call<NotePage>("/pages", "POST", { ...fields, parent_id, id }),
  save: (id: string, expected_version: number, fields: PageFields) =>
    call<NotePage>(`/pages/${id}`, "PUT", { ...fields, expected_version }),
  archive: (page: NotePage, archived: boolean) =>
    call<NotePage>(`/pages/${page.id}/archive`, "PUT", {
      expected_version: page.version,
      archived,
    }),
  move: (
    page: NotePage,
    parent_id: string | null,
    before_id: string | null = null,
  ) =>
    call<NotePage>(`/pages/${page.id}/location`, "PUT", {
      expected_version: page.version,
      parent_id,
      before_id,
    }),
  duplicate: (
    page: NotePage,
    expected_workspace_version: number,
    include_children = true,
  ) =>
    call<NotePage>(`/pages/${page.id}/duplicate`, "POST", {
      expected_version: page.version,
      expected_workspace_version,
      include_children,
      id: crypto.randomUUID(),
    }),
  search: (q: string, signal?: AbortSignal, offset = 0) =>
    call<{ pages: PageSummary[]; total: number }>(
      `/search?${new URLSearchParams({ q, offset: String(offset) })}`,
      "GET",
      undefined,
      signal,
    ),
  revisions: (id: string, offset = 0, signal?: AbortSignal) =>
    call<Revision[]>(
      `/pages/${id}/revisions?offset=${offset}`,
      "GET",
      undefined,
      signal,
    ),
  revision: (id: string, revision: string, signal?: AbortSignal) =>
    call<Revision & { snapshot: PageFields }>(
      `/pages/${id}/revisions/${revision}`,
      "GET",
      undefined,
      signal,
    ),
  restore: (page: NotePage, revision: string) =>
    call<NotePage>(`/pages/${page.id}/revisions/${revision}/restore`, "POST", {
      expected_version: page.version,
    }),
  preferences: (expected_version: number, preferences: Preferences) =>
    call<NotesState>("/preferences", "PUT", {
      ...preferences,
      expected_version,
    }),
  templates: (signal?: AbortSignal) =>
    call<Template[]>("/templates", "GET", undefined, signal),
  import: (
    markdown: string,
    title: string,
    parent_id: string | null = null,
    id = crypto.randomUUID(),
  ) => call<NotePage>("/import", "POST", { id, title, markdown, parent_id }),
  export: (id: string) =>
    call<{ filename: string; markdown: string; document: PageFields }>(
      `/pages/${id}/export`,
    ),
  image: (data: string, id = crypto.randomUUID()) =>
    call<{ id: string; src: string; size: number }>("/images", "POST", {
      id,
      data,
    }),
};
export function download(
  filename: string,
  text: string,
  mime = "text/markdown",
) {
  const url = URL.createObjectURL(
    new Blob([text], { type: `${mime};charset=utf-8` }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
