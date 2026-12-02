import { useEffect, useRef, useState } from "react";
import { Dialog, ErrorMessage } from "../../../shared/ui/Dialog";
import { Icon } from "../../../shared/ui/Icon";
import { vaultApi } from "../api";
import { bytes, tr } from "../i18n";
import type { Document, Folder } from "../types";
import { FolderOptions } from "./common";
interface QueueItem {
  id: number;
  file: File;
  status: "pending" | "uploading" | "uploaded" | "failed";
  error: string;
}
export function UploadDialog({
  document,
  files = [],
  folders,
  folderId,
  onClose,
  onUploaded,
  onDirty,
  onBusy,
}: {
  document?: Document;
  files?: File[];
  folders: Folder[];
  folderId: string | null;
  onClose: () => void;
  onUploaded: () => void;
  onDirty: (v: boolean) => void;
  onBusy: (v: boolean) => void;
}) {
  const next = useRef(0),
    picker = useRef<HTMLInputElement>(null),
    controller = useRef<AbortController | null>(null),
    alive = useRef(true);
  const [queue, setQueue] = useState<QueueItem[]>(() =>
      (files.length <= 30 ? files : []).map((file) => ({
        id: next.current++,
        file,
        status: "pending",
        error: "",
      })),
    ),
    [folder, setFolder] = useState(folderId ?? ""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(
      files.length > 30 ? tr("upload_count_error") : "",
    ),
    [drag, setDrag] = useState(false);
  const queueRef = useRef(queue);
  queueRef.current = queue;
  const pending = queue.some(
    (q) => q.status === "pending" || q.status === "failed",
  );
  useEffect(() => {
    onDirty(pending);
    return () => onDirty(false);
  }, [pending, onDirty]);
  useEffect(() => {
    onBusy(busy);
    return () => onBusy(false);
  }, [busy, onBusy]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      controller.current?.abort();
    };
  }, []);
  function add(files: File[]) {
    if (busy) return;
    if (queue.length + files.length > (document ? 1 : 30)) {
      setError(tr(document ? "replace_count_error" : "upload_count_error"));
      return;
    }
    setError("");
    setQueue((q) => [
      ...q,
      ...files.map((file) => ({
        id: next.current++,
        file,
        status: "pending" as const,
        error: "",
      })),
    ]);
  }
  function update(id: number, value: Partial<QueueItem>) {
    if (alive.current)
      setQueue((q) =>
        q.map((item) => (item.id === id ? { ...item, ...value } : item)),
      );
  }
  async function start() {
    if (controller.current) return;
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    setError("");
    try {
      for (const item of queueRef.current.filter(
        (q) => q.status !== "uploaded",
      )) {
        if (abort.signal.aborted) break;
        if (!item.file.size || item.file.size > 25 * 1024 * 1024) {
          update(item.id, { status: "failed", error: tr("upload_size_error") });
          continue;
        }
        update(item.id, { status: "uploading", error: "" });
        try {
          await vaultApi.upload(
            item.file,
            folder || null,
            document,
            abort.signal,
          );
          update(item.id, { status: "uploaded" });
          if (alive.current) onUploaded();
        } catch (e) {
          update(item.id, {
            status: "failed",
            error:
              (e as Error).name === "AbortError"
                ? tr("upload_cancelled")
                : (e as Error).message,
          });
        }
      }
    } finally {
      controller.current = null;
      if (alive.current) setBusy(false);
    }
  }
  const close = () => {
    if (!busy && (!pending || window.confirm(tr("unsaved")))) onClose();
  };
  const complete = queue.filter((q) => q.status === "uploaded").length;
  return (
    <Dialog
      title={tr(document ? "replace" : "upload_title")}
      onClose={close}
      wide
    >
      <div className="vault-upload-dialog">
        {document ? (
          <p className="muted">{tr("replace_hint")}</p>
        ) : (
          <label className="vault-field">
            {tr("folder")}
            <select
              value={folder}
              disabled={busy}
              onChange={(e) => setFolder(e.target.value)}
            >
              <FolderOptions folders={folders} />
            </select>
          </label>
        )}
        <div
          className={`vault-drop ${drag ? "is-dragging" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            if (!busy) setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            add(Array.from(e.dataTransfer.files));
          }}
        >
          <span className="vault-drop-icon">
            <Icon name="upload" size={28} />
          </span>
          <h3>{tr("drop_title")}</h3>
          <p>{tr("drop_hint")}</p>
          <button
            type="button"
            className="secondary-button"
            disabled={busy || (!!document && queue.length > 0)}
            onClick={() => picker.current?.click()}
          >
            {tr("choose_files")}
          </button>
          <input
            ref={picker}
            type="file"
            className="sr-only"
            tabIndex={-1}
            aria-label={tr("choose_files")}
            multiple={!document}
            accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md,.csv,.json,.docx,.xlsx,.pptx"
            onChange={(e) => {
              add(Array.from(e.target.files ?? []));
              e.target.value = "";
            }}
          />
          <small>{tr("formats")}</small>
        </div>
        <ErrorMessage message={error} />
        {queue.length > 0 && (
          <div className="vault-upload-queue" aria-live="polite">
            {queue.map((item) => (
              <div key={item.id} className="vault-upload-item">
                <Icon name={item.status === "uploaded" ? "check" : "file"} />
                <div>
                  <strong>{item.file.name}</strong>
                  <span>
                    {bytes(item.file.size)} · {tr(item.status)}
                  </span>
                  {item.error && <p className="form-error">{item.error}</p>}
                </div>
                {!busy && item.status !== "uploaded" && (
                  <button
                    className="icon-button"
                    aria-label={`${tr("remove")} · ${item.file.name}`}
                    onClick={() =>
                      setQueue((q) => q.filter((i) => i.id !== item.id))
                    }
                  >
                    <Icon name="x" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        <p className="muted">{tr("upload_limits")}</p>
        <footer className="vault-form-actions">
          <span role="status">
            {queue.length
              ? tr("upload_progress", { done: complete, total: queue.length })
              : ""}
          </span>
          {busy ? (
            <button
              className="secondary-button"
              onClick={() => controller.current?.abort()}
            >
              {tr("stop_upload")}
            </button>
          ) : (
            <>
              <button className="secondary-button" onClick={close}>
                {tr(pending ? "cancel" : "done")}
              </button>
              {pending && (
                <button className="primary-button" onClick={() => void start()}>
                  <Icon name="upload" />
                  {tr("start_upload", { count: queue.length - complete })}
                </button>
              )}
            </>
          )}
        </footer>
      </div>
    </Dialog>
  );
}
