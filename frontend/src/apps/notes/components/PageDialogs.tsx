import { useEffect, useRef, useState } from "react";
import { Dialog, ErrorMessage } from "../../../shared/ui/Dialog";
import { Icon } from "../../../shared/ui/Icon";
import { useApiResource } from "../../../platform/useApiResource";
import { notesApi } from "../api";
import { dateLabel, tr, type MessageKey } from "../i18n";
import {
  defaultFields,
  fieldsOf,
  type NotePage,
  type PageFields,
  type PageSummary,
} from "../types";
import { RichEditor } from "./RichEditor";

export function AppearanceDialog({
  fields,
  onSave,
  onClose,
}: {
  fields: PageFields;
  onSave: (patch: Partial<PageFields>) => void;
  onClose: () => void;
}) {
  const [values, setValues] = useState(fields),
    [tags, setTags] = useState(fields.tags.join(", "));
  const [error, setError] = useState("");
  const icons = [
    "",
    "📝",
    "📚",
    "💡",
    "🌿",
    "🧭",
    "🗒️",
    "☀️",
    "🎯",
    "✨",
    "💭",
    "🎨",
    "🔬",
    "🏡",
    "✍️",
    "📌",
  ];
  return (
    <Dialog title={tr("appearance")} onClose={onClose}>
      <form
        className="notes-dialog-body"
        onSubmit={(e) => {
          e.preventDefault();
          const next = tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean);
          if (
            next.length > 12 ||
            next.some((t) => t.length > 30) ||
            new Set(next.map((t) => t.toLocaleLowerCase())).size !== next.length
          ) {
            setError(tr("tags_hint"));
            return;
          }
          onSave({
            icon: values.icon,
            cover: values.cover,
            font: values.font,
            full_width: values.full_width,
            tags: next,
          });
          onClose();
        }}
      >
        <fieldset>
          <legend>{tr("icon")}</legend>
          <div className="notes-icon-picker">
            {icons.map((icon) => (
              <button
                key={icon}
                type="button"
                className={values.icon === icon ? "is-selected" : ""}
                aria-label={icon || tr("no_icon")}
                aria-pressed={values.icon === icon}
                onClick={() => setValues({ ...values, icon })}
              >
                {icon || <Icon name="x" />}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>{tr("cover")}</legend>
          <div className="notes-cover-picker">
            {(
              ["none", "sage", "ocean", "clay", "lavender", "ink"] as const
            ).map((cover) => (
              <button
                key={cover}
                type="button"
                className={`notes-cover-${cover} ${values.cover === cover ? "is-selected" : ""}`}
                aria-pressed={values.cover === cover}
                onClick={() => setValues({ ...values, cover })}
              >
                {tr(cover)}
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          {tr("font")}
          <select
            aria-label={tr("font")}
            value={values.font}
            onChange={(e) =>
              setValues({
                ...values,
                font: e.target.value as PageFields["font"],
              })
            }
          >
            {(["sans", "serif", "mono"] as const).map((font) => (
              <option key={font} value={font}>
                {tr(font)}
              </option>
            ))}
          </select>
        </label>
        <label className="notes-checkbox">
          <input
            type="checkbox"
            checked={values.full_width}
            onChange={(e) =>
              setValues({ ...values, full_width: e.target.checked })
            }
          />
          {tr("full_width")}
        </label>
        <label>
          {tr("tags")}
          <input
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            aria-describedby="notes-tags-help"
          />
        </label>
        <small id="notes-tags-help">{tr("tags_hint")}</small>
        <ErrorMessage message={error} />
        <div className="notes-dialog-actions">
          <button className="primary-button" type="submit">
            {tr("apply")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
export function MoveDialog({
  page,
  pages,
  onMove,
  busy,
  onClose,
  error,
}: {
  page: NotePage;
  pages: PageSummary[];
  onMove: (parent: string | null, before: string | null) => void;
  busy: boolean;
  onClose: () => void;
  error: string;
}) {
  const [parent, setParent] = useState(page.parent_id ?? ""),
    [before, setBefore] = useState("");
  const excluded = new Set([page.id]);
  for (let changed = true; changed;) {
    changed = false;
    for (const p of pages)
      if (p.parent_id && excluded.has(p.parent_id) && !excluded.has(p.id)) {
        excluded.add(p.id);
        changed = true;
      }
  }
  const choices = pages.filter(
    (p) => !excluded.has(p.id) && !p.effective_archived,
  );
  return (
    <Dialog
      title={tr("move")}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form
        className="notes-dialog-body"
        onSubmit={(e) => {
          e.preventDefault();
          onMove(parent || null, before || null);
        }}
      >
        <label>
          {tr("parent")}
          <select
            aria-label={tr("parent")}
            value={parent}
            disabled={busy}
            onChange={(e) => {
              setParent(e.target.value);
              setBefore("");
            }}
          >
            <option value="">{tr("root")}</option>
            {choices.map((p) => (
              <option key={p.id} value={p.id}>
                {p.icon} {p.title || tr("untitled")}
              </option>
            ))}
          </select>
        </label>
        <label>
          {tr("before")}
          <select
            aria-label={tr("before")}
            value={before}
            disabled={busy}
            onChange={(e) => setBefore(e.target.value)}
          >
            <option value="">{tr("last")}</option>
            {choices
              .filter((p) => (p.parent_id ?? "") === parent)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {tr("before_page", { title: p.title || tr("untitled") })}
                </option>
              ))}
          </select>
        </label>
        <ErrorMessage message={error} />
        <div className="notes-dialog-actions">
          <button type="submit" className="primary-button" disabled={busy}>
            {tr("move")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
export function HistoryDialog({
  page,
  onRestore,
  busy,
  error,
  onClose,
}: {
  page: NotePage;
  onRestore: (id: string) => void;
  busy: boolean;
  error: string;
  onClose: () => void;
}) {
  const [offset, setOffset] = useState(0),
    [selected, setSelected] = useState<string | null>(null);
  const list = useApiResource(
    (signal) => notesApi.revisions(page.id, offset, signal),
    [page.id, offset],
  );
  const revision = useApiResource(
    (signal) =>
      selected
        ? notesApi.revision(page.id, selected, signal)
        : Promise.resolve(null),
    [page.id, selected],
  );
  return (
    <Dialog
      title={tr("history")}
      onClose={() => {
        if (!busy) onClose();
      }}
      wide
    >
      <div className="notes-history">
        <p className="muted">{tr("history_help")}</p>
        <ErrorMessage message={error || list.error || revision.error} />
        <div className="notes-history-layout">
          <div className="notes-revision-list">
            {list.loading && <p role="status">{tr("loading")}</p>}
            {list.data?.map((r) => (
              <button
                type="button"
                key={r.id}
                className={selected === r.id ? "is-selected" : ""}
                onClick={() => setSelected(r.id)}
              >
                <strong>{tr("revision", { version: r.version })}</strong>
                <span>{dateLabel(r.created_at, true)}</span>
                <small>{tr(`reason_${r.reason}` as MessageKey)}</small>
              </button>
            ))}
            <div className="notes-history-pagination">
              {offset > 0 && (
                <button
                  type="button"
                  onClick={() => setOffset(Math.max(0, offset - 50))}
                >
                  {tr("recent")}
                </button>
              )}
              {list.data?.length === 50 && (
                <button type="button" onClick={() => setOffset(offset + 50)}>
                  {tr("load_more")}
                </button>
              )}
            </div>
          </div>
          <div className="notes-revision-preview">
            {revision.loading && selected && (
              <p role="status">{tr("loading")}</p>
            )}
            {revision.data && (
              <>
                <div className="notes-revision-heading">
                  <h3>{revision.data.title || tr("untitled")}</h3>
                  <button
                    type="button"
                    className="secondary-button"
                    disabled={
                      busy ||
                      page.locked ||
                      page.effective_archived ||
                      revision.data.version === page.version
                    }
                    onClick={() => {
                      if (window.confirm(tr("restore_confirm")))
                        onRestore(revision.data!.id);
                    }}
                  >
                    {tr("restore_revision")}
                  </button>
                </div>
                <RichEditor
                  key={revision.data.id}
                  content={revision.data.snapshot.content}
                  readOnly
                />
              </>
            )}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
export function ImportDialog({
  onCreated,
  onBusy,
  onClose,
}: {
  onCreated: (page: NotePage) => void;
  onBusy: (busy: boolean) => void;
  onClose: () => void;
}) {
  const [file, setFile] = useState<File | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const alive = useRef(true),
    pending = useRef(false),
    requestId = useRef(crypto.randomUUID());
  useEffect(
    () => () => {
      alive.current = false;
      onBusy(false);
    },
    [],
  );
  async function submit() {
    if (!file || pending.current) return;
    if (file.size > 1_000_000) {
      setError(tr("import_invalid"));
      return;
    }
    pending.current = true;
    setBusy(true);
    onBusy(true);
    setError("");
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      );
      let page: NotePage;
      if (file.name.toLowerCase().endsWith(".json")) {
        const document = JSON.parse(text) as PageFields;
        if (
          !document ||
          typeof document !== "object" ||
          document.content?.type !== "doc"
        )
          throw new Error(tr("import_invalid"));
        page = await notesApi.create(
          fieldsOf({ ...defaultFields(), ...document }),
          null,
          requestId.current,
        );
      } else {
        if (!/\.(md|markdown|txt)$/i.test(file.name) || text.length > 200_000)
          throw new Error(tr("import_invalid"));
        page = await notesApi.import(text, "", null, requestId.current);
      }
      if (alive.current) {
        onBusy(false);
        onCreated(page);
        onClose();
      }
    } catch (e) {
      if (alive.current && (e as Error).name !== "AbortError")
        setError((e as Error).message);
    } finally {
      pending.current = false;
      if (alive.current) {
        setBusy(false);
        onBusy(false);
      }
    }
  }
  return (
    <Dialog
      title={tr("import_title")}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form
        className="notes-dialog-body"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p className="muted">{tr("import_help")}</p>
        <label>
          {tr("file")}
          <input
            type="file"
            accept=".md,.markdown,.txt,.json"
            disabled={busy}
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              requestId.current = crypto.randomUUID();
            }}
          />
        </label>
        <ErrorMessage message={error} />
        <div className="notes-dialog-actions">
          <button
            type="submit"
            className="primary-button"
            disabled={!file || busy}
          >
            {tr(busy ? "import_busy" : "import")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
