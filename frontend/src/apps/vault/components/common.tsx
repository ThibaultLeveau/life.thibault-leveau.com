import { Icon } from "../../../shared/ui/Icon";
import type { Document, Folder, Revision } from "../types";
import { tr, dateLabel } from "../i18n";
export function FileMark({
  revision,
  large = false,
}: {
  revision: Revision;
  large?: boolean;
}) {
  const kind =
    revision.media_type === "application/pdf"
      ? "pdf"
      : revision.media_type.startsWith("image/")
        ? "image"
        : revision.media_type.includes("openxmlformats")
          ? "office"
          : "text";
  const extension =
    revision.filename.split(".").at(-1)?.toUpperCase() ?? "FILE";
  return (
    <span
      className={`vault-file-mark ${large ? "is-large" : ""}`}
      data-kind={kind}
      aria-hidden="true"
    >
      <Icon name="file" size={large ? 42 : 25} />
      <span>{extension}</span>
    </span>
  );
}
export function folderPath(folders: Folder[], id: string | null): string {
  const names: string[] = [];
  let current = id;
  const seen = new Set<string>();
  while (current && !seen.has(current)) {
    seen.add(current);
    const row = folders.find((f) => f.id === current);
    if (!row) break;
    names.unshift(row.name);
    current = row.parent_id;
  }
  return names.join(" / ") || tr("root");
}
export function FolderOptions({
  folders,
  exclude,
}: {
  folders: Folder[];
  exclude?: string;
}) {
  const descendants = new Set(exclude ? [exclude] : []);
  for (let i = 0; i < 8; i++)
    for (const f of folders)
      if (f.parent_id && descendants.has(f.parent_id)) descendants.add(f.id);
  return (
    <>
      <option value="">{tr("root")}</option>
      {folders
        .filter((f) => !descendants.has(f.id))
        .sort((a, b) =>
          folderPath(folders, a.id).localeCompare(folderPath(folders, b.id)),
        )
        .map((f) => (
          <option key={f.id} value={f.id}>
            {folderPath(folders, f.id)}
          </option>
        ))}
    </>
  );
}
export function Expiry({ document }: { document: Document }) {
  if (!document.expires_on) return null;
  const days =
    (new Date(`${document.expires_on}T12:00:00`).getTime() - Date.now()) /
    86400000;
  return (
    <span className={`vault-expiry ${days < 0 ? "is-expired" : ""}`}>
      <Icon name="calendar" size={14} />
      {days < 0 ? tr("expired") : dateLabel(document.expires_on)}
    </span>
  );
}
export function LoadState({
  error,
  onRetry,
}: {
  error: string;
  onRetry: () => void;
}) {
  return (
    <div className="vault-state" role={error ? "alert" : "status"}>
      <Icon name={error ? "info" : "vault"} size={32} />
      <h2>{tr(error ? "load_error" : "loading")}</h2>
      {error && (
        <>
          <p>{error}</p>
          <button className="secondary-button" onClick={onRetry}>
            {tr("retry")}
          </button>
        </>
      )}
    </div>
  );
}
