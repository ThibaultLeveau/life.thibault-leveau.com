import { useEffect, useState } from "react";
import { useApiAction, useApiResource } from "../../../platform/useApiResource";
import { Dialog, ErrorMessage } from "../../../shared/ui/Dialog";
import { Icon } from "../../../shared/ui/Icon";
import { contentUrl, vaultApi } from "../api";
import { bytes, dateLabel, tr, type MessageKey } from "../i18n";
import type { Detail, Document, Folder } from "../types";
import { FileMark, FolderOptions, LoadState } from "./common";
export function DocumentDialog({
  id,
  folders,
  onClose,
  onSaved,
  onReplace,
  onDirty,
  onBusy,
}: {
  id: string;
  folders: Folder[];
  onClose: () => void;
  onSaved: () => void;
  onReplace: (doc: Document) => void;
  onDirty: (v: boolean) => void;
  onBusy: (v: boolean) => void;
}) {
  const resource = useApiResource(
    (signal) => vaultApi.detail(id, signal),
    [id],
  );
  return (
    <Dialog
      title={resource.data?.title ?? tr("details")}
      onClose={onClose}
      wide
      initialFocus="close"
    >
      {resource.data ? (
        <DocumentEditor
          key={`${id}:${resource.data.version}`}
          doc={resource.data}
          folders={folders}
          onClose={onClose}
          onSaved={() => {
            onSaved();
            resource.reload();
          }}
          onReplace={onReplace}
          onDirty={onDirty}
          onBusy={onBusy}
        />
      ) : (
        <LoadState error={resource.error} onRetry={resource.reload} />
      )}
    </Dialog>
  );
}
function DocumentEditor({
  doc,
  folders,
  onClose,
  onSaved,
  onReplace,
  onDirty,
  onBusy,
}: {
  doc: Detail;
  folders: Folder[];
  onClose: () => void;
  onSaved: () => void;
  onReplace: (doc: Document) => void;
  onDirty: (v: boolean) => void;
  onBusy: (v: boolean) => void;
}) {
  const initial = {
    title: doc.title,
    notes: doc.notes,
    tags: doc.tags.join(", "),
    folder_id: doc.folder_id ?? "",
    favorite: doc.favorite,
    document_date: doc.document_date ?? "",
    expires_on: doc.expires_on ?? "",
  };
  const [form, setForm] = useState(initial),
    [tab, setTab] = useState<"details" | "versions" | "history">("details"),
    [textView, setTextView] = useState(!navigator.pdfViewerEnabled);
  const action = useApiAction();
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);
  useEffect(() => {
    onBusy(action.busy);
    return () => onBusy(false);
  }, [action.busy, onBusy]);
  const frozen = !!doc.deleted_at;
  function mutate(kind: "trash" | "restore" | "delete") {
    if (
      (kind === "trash" || kind === "delete") &&
      !window.confirm(
        tr(kind === "trash" ? "trash_confirm" : "delete_confirm", { count: 1 }),
      )
    )
      return;
    void action.run(
      () => vaultApi.batch([doc], kind),
      () => {
        onDirty(false);
        onBusy(false);
        onSaved();
        onClose();
      },
    );
  }
  return (
    <div className="vault-document-dialog">
      <div className="vault-document-actions">
        <a className="primary-button" href={contentUrl(doc.id)} download>
          <Icon name="download" />
          {tr("download_original")}
        </a>
        {!frozen && (
          <button
            className="secondary-button"
            disabled={action.busy || dirty}
            onClick={() => onReplace(doc)}
          >
            <Icon name="upload" />
            {tr("replace")}
          </button>
        )}
        {frozen ? (
          <button
            className="secondary-button"
            disabled={action.busy}
            onClick={() => mutate("restore")}
          >
            <Icon name="restore" />
            {tr("restore")}
          </button>
        ) : (
          <button
            className="icon-button"
            disabled={action.busy || dirty}
            aria-label={tr("trash_action")}
            onClick={() => mutate("trash")}
          >
            <Icon name="trash" />
          </button>
        )}
      </div>
      {frozen && <p className="vault-notice">{tr("trash_hint")}</p>}
      <div className="vault-document-layout">
        <section className="vault-preview" aria-label={tr("preview")}>
          {doc.current.previewable &&
            doc.current.media_type === "application/pdf" &&
            navigator.pdfViewerEnabled && doc.text && (
              <button
                type="button"
                className="secondary-button vault-preview-switch"
                onClick={() => setTextView(!textView)}
              >
                {tr(textView ? "pdf_preview" : "text_preview")}
              </button>
            )}
          {doc.current.previewable &&
          doc.current.media_type.startsWith("image/") ? (
            <img
              src={contentUrl(doc.id, doc.current.number, true)}
              alt={doc.title}
            />
          ) : doc.current.previewable &&
            doc.current.media_type === "application/pdf" &&
            !textView && navigator.pdfViewerEnabled ? (
            <iframe
              title={`${tr("preview")} · ${doc.title}`}
              src={`${contentUrl(doc.id, doc.current.number, true)}#navpanes=0&view=FitH`}
            />
          ) : doc.text ? (
            <pre>{doc.text}</pre>
          ) : (
            <div className="vault-preview-placeholder">
              <FileMark revision={doc.current} large />
              <h3>{tr("no_preview")}</h3>
              <p>{tr("no_preview_hint")}</p>
            </div>
          )}
          <p className="vault-index-state">
            <Icon name="info" size={16} />
            {tr(`index_${doc.current.text_status}` as MessageKey)}
          </p>
        </section>
        <div className="vault-inspector">
          <div className="vault-tabs" role="tablist" aria-label={tr("details")}>
            {(["details", "versions", "history"] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                aria-controls={`vault-${value}-panel`}
                id={`vault-${value}-tab`}
                tabIndex={tab === value ? 0 : -1}
                onClick={() => setTab(value)}
                onKeyDown={(e) => {
                  const values = ["details", "versions", "history"] as const;
                  const i = values.indexOf(value);
                  if (
                    ["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)
                  ) {
                    e.preventDefault();
                    const n =
                      e.key === "Home"
                        ? 0
                        : e.key === "End"
                          ? 2
                          : (i + (e.key === "ArrowRight" ? 1 : 2)) % 3;
                    setTab(values[n]);
                    document.getElementById(`vault-${values[n]}-tab`)?.focus();
                  }
                }}
              >
                {tr(value)}
                {value === "versions" && <span>{doc.revisions.length}</span>}
              </button>
            ))}
          </div>
          {tab === "details" && (
            <form
              className="vault-form"
              role="tabpanel"
              id="vault-details-panel"
              aria-labelledby="vault-details-tab"
              onSubmit={(e) => {
                e.preventDefault();
                void action.run(
                  () =>
                    vaultApi.edit(doc.id, {
                      ...form,
                      expected_version: doc.version,
                      tags: form.tags
                        .split(",")
                        .map((t) => t.trim())
                        .filter(Boolean),
                      folder_id: form.folder_id || null,
                      document_date: form.document_date || null,
                      expires_on: form.expires_on || null,
                    }),
                  () => {
                    onDirty(false);
                    onSaved();
                  },
                );
              }}
            >
              <fieldset disabled={frozen || action.busy}>
                <label>
                  {tr("title")}
                  <input
                    value={form.title}
                    maxLength={200}
                    required
                    onChange={(e) =>
                      setForm({ ...form, title: e.target.value })
                    }
                  />
                </label>
                <label>
                  {tr("folder")}
                  <select
                    value={form.folder_id}
                    onChange={(e) =>
                      setForm({ ...form, folder_id: e.target.value })
                    }
                  >
                    <FolderOptions folders={folders} />
                  </select>
                </label>
                <label>
                  {tr("tags")}
                  <input
                    value={form.tags}
                    maxLength={500}
                    placeholder={tr("tags_hint")}
                    onChange={(e) => setForm({ ...form, tags: e.target.value })}
                  />
                </label>
                <div className="vault-form-pair">
                  <label>
                    {tr("document_date")}
                    <input
                      type="date"
                      min="1900-01-01"
                      max="2199-12-31"
                      value={form.document_date}
                      onChange={(e) =>
                        setForm({ ...form, document_date: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    {tr("expiry")}
                    <input
                      type="date"
                      min="1900-01-01"
                      max="2199-12-31"
                      value={form.expires_on}
                      onChange={(e) =>
                        setForm({ ...form, expires_on: e.target.value })
                      }
                    />
                  </label>
                </div>
                <label>
                  {tr("notes")}
                  <textarea
                    value={form.notes}
                    rows={3}
                    maxLength={5000}
                    placeholder={tr("notes_hint")}
                    onChange={(e) =>
                      setForm({ ...form, notes: e.target.value })
                    }
                  />
                </label>
                <label className="vault-checkbox">
                  <input
                    type="checkbox"
                    checked={form.favorite}
                    onChange={(e) =>
                      setForm({ ...form, favorite: e.target.checked })
                    }
                  />
                  {tr("favorite")}
                </label>
              </fieldset>
              {!frozen && (
                <button
                  className="primary-button"
                  disabled={!dirty || action.busy}
                >
                  {tr(action.busy ? "saving" : "save")}
                </button>
              )}
              <dl className="vault-file-facts">
                <div>
                  <dt>{tr("filename")}</dt>
                  <dd>{doc.current.filename}</dd>
                </div>
                <div>
                  <dt>{tr("size")}</dt>
                  <dd>{bytes(doc.current.size)}</dd>
                </div>
                <div>
                  <dt>{tr("created")}</dt>
                  <dd>{dateLabel(doc.created_at)}</dd>
                </div>
                <div>
                  <dt>{tr("modified")}</dt>
                  <dd>{dateLabel(doc.updated_at)}</dd>
                </div>
              </dl>
              <details className="vault-checksum">
                <summary>{tr("checksum")}</summary>
                <code>{doc.current.sha256}</code>
              </details>
            </form>
          )}
          {tab === "versions" && (
            <section
              className="vault-version-list"
              role="tabpanel"
              id="vault-versions-panel"
              aria-labelledby="vault-versions-tab"
            >
              <p className="muted">{tr("all_versions")}</p>
              {doc.revisions.map((revision) => (
                <article key={revision.id}>
                  <div>
                    <strong>
                      {tr("version", { number: revision.number })}
                    </strong>
                    {revision.number === doc.current.number && (
                      <span className="vault-tag">{tr("current_version")}</span>
                    )}
                    <p>{revision.filename}</p>
                    <small>
                      {dateLabel(revision.created_at)} · {bytes(revision.size)}
                    </small>
                  </div>
                  <a
                    className="icon-button"
                    href={contentUrl(doc.id, revision.number)}
                    download
                    aria-label={`${tr("download")} · ${tr("version", { number: revision.number })}`}
                  >
                    <Icon name="download" />
                  </a>
                </article>
              ))}
            </section>
          )}
          {tab === "history" && (
            <section
              className="vault-history"
              role="tabpanel"
              id="vault-history-panel"
              aria-labelledby="vault-history-tab"
            >
              {doc.events.map((event) => (
                <article key={event.id}>
                  <Icon name="clock" />
                  <div>
                    <strong>{tr(`event_${event.kind}` as MessageKey)}</strong>
                    <small>{dateLabel(event.created_at)}</small>
                  </div>
                </article>
              ))}
            </section>
          )}
          <ErrorMessage message={action.error} />
          {frozen && (
            <button
              className="danger-button"
              disabled={action.busy}
              onClick={() => mutate("delete")}
            >
              {tr("delete")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
