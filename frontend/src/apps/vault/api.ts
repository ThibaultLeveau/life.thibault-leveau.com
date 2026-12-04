import { api } from "../../platform/api";
import type {
  BatchAction,
  Detail,
  Document,
  DocumentEdit,
  Folder,
  Overview,
  Results,
} from "./types";
const base = "/vault";
export function contentUrl(id: string, revision?: number, preview = false) {
  const query = new URLSearchParams();
  if (revision) query.set("revision", String(revision));
  if (preview) query.set("preview", "true");
  return `/api/v1${base}/documents/${encodeURIComponent(id)}/content?${query}`;
}
export const vaultApi = {
  overview: (signal?: AbortSignal) =>
    api<Overview>(`${base}/overview`, "GET", undefined, signal),
  search: (query: URLSearchParams, signal?: AbortSignal) =>
    api<Results>(`${base}/documents?${query}`, "GET", undefined, signal),
  detail: (id: string, signal?: AbortSignal) =>
    api<Detail>(`${base}/documents/${id}`, "GET", undefined, signal),
  edit: (id: string, payload: DocumentEdit) =>
    api<Detail>(`${base}/documents/${id}`, "PUT", payload),
  folder: (name: string, parent_id: string | null, folder?: Folder) =>
    api<Folder>(
      `${base}/folders${folder ? `/${folder.id}` : ""}`,
      folder ? "PUT" : "POST",
      {
        name,
        parent_id,
        ...(folder ? { expected_version: folder.version } : {}),
      },
    ),
  deleteFolder: (folder: Folder) =>
    api<void>(
      `${base}/folders/${folder.id}?expected_version=${folder.version}`,
      "DELETE",
    ),
  batch: (
    documents: Document[],
    action: BatchAction,
    folder_id: string | null = null,
    folders: Folder[] = [],
  ) =>
    api<{ affected: number }>(`${base}/documents/batch`, "POST", {
      documents: documents.map(({ id, version }) => ({
        id,
        expected_version: version,
      })),
      action,
      folder_id,
      folders: folders.map(({ id, version }) => ({
        id,
        expected_version: version,
      })),
    }),
  preferences: (view: "list" | "grid") =>
    api<{ view: "list" | "grid" }>(`${base}/preferences`, "PUT", { view }),
  upload: (
    file: File,
    folder_id: string | null,
    document: Document | undefined,
    signal: AbortSignal,
  ) => {
    const query = new URLSearchParams({ filename: file.name });
    if (document) {
      query.set("document_id", document.id);
      query.set("expected_version", String(document.version));
    } else if (folder_id) query.set("folder_id", folder_id);
    return api<Detail>(`${base}/files?${query}`, "POST", file, signal);
  },
};
