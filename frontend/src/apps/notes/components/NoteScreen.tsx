import { useCallback, useEffect, useRef, useState } from "react";
import { useApiResource } from "../../../platform/useApiResource";
import { Dialog, ErrorMessage } from "../../../shared/ui/Dialog";
import { Icon } from "../../../shared/ui/Icon";
import { download, notesApi } from "../api";
import { dateLabel, tr } from "../i18n";
import {
  documentText,
  fieldsOf,
  type NotePage,
  type NotesState,
} from "../types";
import { useDraft } from "../useDraft";
import { AppearanceDialog, HistoryDialog, MoveDialog } from "./PageDialogs";
import { RichEditor } from "./RichEditor";

interface Props {
  id: string;
  navigationBusy: boolean;
  state: NotesState;
  onSaved: (page: NotePage) => void;
  onReload: () => void;
  onOpen: (id: string) => void;
  onCreated: (page: NotePage) => void;
  onCreateChild: (id: string) => void;
  onDirty: (value: boolean) => void;
  onBusy: (value: boolean) => void;
  onFlush: (flush: (() => Promise<NotePage | null>) | null) => void;
}
export function NoteScreen(props: Props) {
  const resource = useApiResource(
    (signal) => notesApi.page(props.id, signal),
    [props.id],
  );
  if (resource.error)
    return (
      <div className="notes-load-state">
        <ErrorMessage message={resource.error} />
        <button className="secondary-button" onClick={resource.reload}>
          {tr("retry")}
        </button>
      </div>
    );
  if (!resource.data)
    return (
      <div
        className="notes-document-skeleton"
        role="status"
        aria-label={tr("loading")}
      >
        <span />
        <span />
        <span />
        <span />
      </div>
    );
  return <NoteContent key={props.id} {...props} initial={resource.data} />;
}
function NoteContent({
  initial,
  navigationBusy,
  state,
  onSaved,
  onReload,
  onOpen,
  onCreated,
  onCreateChild,
  onDirty,
  onBusy,
  onFlush,
}: Props & { initial: NotePage }) {
  const [saving, setSaving] = useState(false),
    [actionBusy, setActionBusy] = useState(false),
    [uploadBusy, setUploadBusy] = useState(false);
  const note = useDraft(initial, onSaved, onDirty, setSaving);
  const [dialog, setDialog] = useState<
    "actions" | "appearance" | "move" | "history" | null
  >(null);
  const [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const pending = useRef(false),
    alive = useRef(true),
    title = useRef<HTMLInputElement>(null);
  const recoveryId = useRef(crypto.randomUUID());
  const actionPending = useRef(false);
  const page = note.base.current,
    fields = note.draft,
    busy = saving || actionBusy || uploadBusy || navigationBusy;
  const readOnly = page.effective_archived || fields.locked || navigationBusy;
  const flush = useCallback(async () => {
    if (uploadBusy || actionPending.current) return null;
    const page = await note.flush();
    if (page) onBusy(false);
    return page;
  }, [note.flush, uploadBusy, onBusy]);
  useEffect(() => {
    onFlush(flush);
    return () => onFlush(null);
  }, [flush, onFlush]);
  useEffect(() => {
    onBusy(busy);
  }, [busy, onBusy]);
  useEffect(() => {
    alive.current = true;
    if (!initial.title && !initial.effective_archived) title.current?.focus();
    return () => {
      alive.current = false;
      onBusy(false);
    };
  }, []);
  useEffect(() => {
    const save = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void flush();
      }
    };
    window.addEventListener("keydown", save);
    return () => window.removeEventListener("keydown", save);
  }, [flush]);
  async function perform<T>(
    operation: (fresh: NotePage) => Promise<T>,
    accept: (result: T) => void,
    saveFirst = true,
  ) {
    if (pending.current || uploadBusy) return;
    pending.current = true;
    setError("");
    const fresh = saveFirst ? await flush() : page;
    if (!fresh || !alive.current) {
      pending.current = false;
      return;
    }
    actionPending.current = true;
    setActionBusy(true);
    onBusy(true);
    let result: T | undefined;
    let success = false;
    try {
      result = await operation(fresh);
      success = true;
    } catch (e) {
      if (alive.current && (e as Error).name !== "AbortError")
        setError((e as Error).message);
    } finally {
      actionPending.current = false;
      pending.current = false;
      if (alive.current) {
        setActionBusy(false);
        onBusy(false);
      }
    }
    if (success && alive.current) accept(result as T);
  }
  function accepted(result: NotePage) {
    note.reset(result);
    onReload();
    setDialog(null);
  }
  const ancestors = [];
  let parent = state.pages.find((p) => p.id === page.parent_id);
  while (parent && ancestors.length < 12) {
    ancestors.unshift(parent);
    parent = state.pages.find((p) => p.id === parent!.parent_id);
  }
  const children = state.pages.filter(
    (p) => p.parent_id === page.id && !p.effective_archived,
  );
  const text = documentText(fields.content).trim(),
    words = text ? text.split(/\s+/).length : 0;
  return (
    <article
      className={`notes-document notes-font-${fields.font} ${fields.full_width ? "notes-wide" : ""}`}
    >
      <div className="notes-page-bar">
        <div
          className={`notes-save-status ${note.status === "error" ? "is-error" : ""}`}
          role="status"
          aria-live="polite"
        >
          <Icon
            name={
              note.status === "saved"
                ? "check"
                : note.status === "error"
                  ? "info"
                  : "timer"
            }
          />
          <span>
            {tr(
              note.status === "dirty"
                ? "unsaved"
                : note.status === "error"
                  ? "save_failed"
                  : note.status,
            )}
          </span>
        </div>
        <div className="notes-page-commands">
          <button
            type="button"
            className={`icon-button ${fields.favorite ? "is-favorite" : ""}`}
            aria-label={tr(
              fields.favorite ? "favorite_remove" : "favorite_add",
            )}
            title={tr(fields.favorite ? "favorite_remove" : "favorite_add")}
            aria-pressed={fields.favorite}
            disabled={page.effective_archived || actionBusy}
            onClick={() => note.change({ favorite: !fields.favorite })}
          >
            <Icon name="star" />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={tr("history")}
            title={tr("history")}
            disabled={busy}
            onClick={() =>
              void perform(
                async (p) => p,
                () => setDialog("history"),
              )
            }
          >
            <Icon name="restore" />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={tr("page_actions")}
            title={tr("page_actions")}
            disabled={busy}
            onClick={() => setDialog("actions")}
          >
            <Icon name="more" />
          </button>
        </div>
      </div>
      {fields.cover !== "none" && (
        <div
          className={`notes-page-cover notes-cover-${fields.cover}`}
          aria-hidden="true"
        >
          <span />
          <span />
        </div>
      )}
      <div className="notes-writing-area">
        {ancestors.length > 0 && (
          <nav className="notes-parent-path" aria-label={tr("parent")}>
            {ancestors.map((p) => (
              <button key={p.id} type="button" onClick={() => onOpen(p.id)}>
                {p.icon} {p.title || tr("untitled")}
                <Icon name="chevron" size={12} />
              </button>
            ))}
          </nav>
        )}
        {page.effective_archived && (
          <div className="notes-banner">
            <Icon name="archive" />
            <span>{tr("archived_notice")}</span>
            {page.archived_at ? (
              <button
                className="secondary-button"
                disabled={busy}
                onClick={() =>
                  void perform((p) => notesApi.archive(p, false), accepted)
                }
              >
                {tr("restore")}
              </button>
            ) : (
              <span>{tr("restore_parent")}</span>
            )}
          </div>
        )}
        {fields.locked && !page.effective_archived && (
          <div className="notes-lock-notice">
            <Icon name="info" />
            <span>{tr("locked_notice")}</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => note.change({ locked: false })}
            >
              {tr("unlock")}
            </button>
          </div>
        )}
        <ErrorMessage message={error} />
        {notice && (
          <p role="status" className="notes-notice">
            {notice}
          </p>
        )}
        {note.error && (
          <div className="notes-save-error" role="alert">
            <p>{note.error}</p>
            <p>{tr("save_failed")}</p>
            <div>
              <button
                className="secondary-button"
                disabled={busy}
                onClick={() => void flush()}
              >
                {tr("retry")}
              </button>
              <button
                className="secondary-button"
                disabled={busy}
                onClick={() =>
                  void perform(
                    () =>
                      notesApi.create(
                        { ...fieldsOf(note.draft), locked: false },
                        null,
                        recoveryId.current,
                      ),
                    (p) => {
                      note.reset(p);
                      onDirty(false);
                      onCreated(p);
                    },
                    false,
                  )
                }
              >
                {tr("save_copy")}
              </button>
              <button
                className="text-button"
                disabled={busy}
                onClick={() => {
                  if (window.confirm(tr("reload_confirm")))
                    void perform(() => notesApi.page(page.id), accepted, false);
                }}
              >
                {tr("reload")}
              </button>
            </div>
          </div>
        )}
        <h1 className="sr-only">{fields.title || tr("untitled")}</h1>
        <div className="notes-title-area">
          <button
            type="button"
            className={`notes-page-icon ${!fields.icon ? "is-empty" : ""}`}
            aria-label={tr("appearance")}
            disabled={readOnly || busy}
            onClick={() => setDialog("appearance")}
          >
            {fields.icon || <Icon name="book" size={30} />}
          </button>
          <input
            ref={title}
            className="notes-page-title"
            aria-label={tr("page_title")}
            placeholder={tr("untitled")}
            maxLength={200}
            value={fields.title}
            readOnly={readOnly}
            disabled={actionBusy || navigationBusy}
            onChange={(e) => note.change({ title: e.target.value })}
          />
          <div className="notes-page-meta">
            <span>{dateLabel(page.updated_at)}</span>
            {fields.is_template && (
              <span className="notes-tag">{tr("templates")}</span>
            )}
            {fields.tags.map((tag) => (
              <span className="notes-tag" key={tag}>
                {tag}
              </span>
            ))}
            {!readOnly && (
              <button
                type="button"
                className="notes-subtle-button"
                onClick={() => setDialog("appearance")}
              >
                {tr("appearance")}
              </button>
            )}
          </div>
        </div>
        <RichEditor
          content={fields.content}
          onChange={(content) => note.change({ content })}
          readOnly={readOnly || actionBusy}
          pages={state.pages}
          onBusy={setUploadBusy}
          onOpenPage={onOpen}
        />
        <div className="notes-document-footer">
          <span>{tr("word_count", { count: words })}</span>
          <span>
            {tr("read_time", { count: Math.max(1, Math.ceil(words / 220)) })}
          </span>
          <span>{tr("character_count", { count: text.length })}</span>
        </div>
        {(children.length > 0 || !readOnly) && (
          <section className="notes-related">
            <div className="notes-section-heading">
              <h2>{tr("subpages")}</h2>
              {!readOnly && (
                <button
                  type="button"
                  className="notes-subtle-button"
                  disabled={busy}
                  onClick={() => onCreateChild(page.id)}
                >
                  <Icon name="plus" />
                  {tr("add_child")}
                </button>
              )}
            </div>
            {children.map((child) => (
              <button
                type="button"
                className="notes-related-link"
                key={child.id}
                onClick={() => onOpen(child.id)}
              >
                <span>{child.icon || <Icon name="book" />}</span>
                {child.title || tr("untitled")}
                <Icon name="chevron" />
              </button>
            ))}
          </section>
        )}
        {page.backlinks.length > 0 && (
          <section className="notes-related">
            <h2>{tr("backlinks")}</h2>
            {page.backlinks.map((p) => (
              <button
                type="button"
                className="notes-related-link"
                key={p.id}
                onClick={() => onOpen(p.id)}
              >
                <Icon name="link" />
                {p.title || tr("untitled")}
              </button>
            ))}
          </section>
        )}
      </div>
      {dialog === "appearance" && (
        <AppearanceDialog
          fields={fields}
          onSave={note.change}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "move" && (
        <MoveDialog
          page={page}
          pages={state.pages}
          busy={busy}
          error={error}
          onClose={() => setDialog(null)}
          onMove={(parent, before) =>
            void perform((p) => notesApi.move(p, parent, before), accepted)
          }
        />
      )}
      {dialog === "history" && (
        <HistoryDialog
          page={page}
          busy={busy}
          error={error}
          onClose={() => setDialog(null)}
          onRestore={(id) =>
            void perform((p) => notesApi.restore(p, id), accepted)
          }
        />
      )}
      {dialog === "actions" && (
        <Dialog
          title={tr("page_actions")}
          onClose={() => {
            if (!busy) setDialog(null);
          }}
        >
          <div className="notes-action-menu">
            <ErrorMessage message={error} />
            {!page.effective_archived && (
              <>
                <button
                  type="button"
                  disabled={busy || fields.locked}
                  onClick={() => setDialog("appearance")}
                >
                  <Icon name="edit" />
                  {tr("appearance")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    note.change({ locked: !fields.locked });
                    setDialog(null);
                  }}
                >
                  <Icon name="select" />
                  {tr(fields.locked ? "unlock" : "lock")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    note.change({ is_template: !fields.is_template });
                    setDialog(null);
                  }}
                >
                  <Icon name="copy" />
                  {tr(fields.is_template ? "template_off" : "template_on")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setDialog("move")}
                >
                  <Icon name="folder" />
                  {tr("move")}
                </button>
              </>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void perform(
                  async (p) => {
                    const current = await notesApi.state();
                    return notesApi.duplicate(p, current.version);
                  },
                  (p) => {
                    setDialog(null);
                    onCreated(p);
                  },
                )
              }
            >
              <Icon name="copy" />
              {tr("duplicate")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void perform(
                  (p) => notesApi.export(p.id),
                  (result) => {
                    download(result.filename, result.markdown);
                    setDialog(null);
                  },
                )
              }
            >
              <Icon name="download" />
              {tr("export")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void perform(
                  (p) => notesApi.export(p.id),
                  (result) => {
                    download(
                      result.filename.replace(/\.md$/, ".json"),
                      JSON.stringify(result.document, null, 2),
                      "application/json",
                    );
                    setDialog(null);
                  },
                )
              }
            >
              <Icon name="download" />
              {tr("export_json")}
            </button>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard
                  .writeText(`${location.origin}/notes?page=${page.id}`)
                  .then(() => {
                    setNotice(tr("link_copied"));
                    setDialog(null);
                  })
                  .catch(() => setError(tr("error")));
              }}
            >
              <Icon name="link" />
              {tr("copy_link")}
            </button>
            {!page.effective_archived && (
              <button
                type="button"
                className="notes-danger"
                disabled={busy}
                onClick={() => {
                  if (window.confirm(tr("archive_confirm")))
                    void perform((p) => notesApi.archive(p, true), accepted);
                }}
              >
                <Icon name="archive" />
                {tr("archive_action")}
              </button>
            )}
            <p className="notes-action-metadata">
              {tr("created", { date: dateLabel(page.created_at, true) })}
              <br />
              {tr("edited", { date: dateLabel(page.updated_at, true) })}
            </p>
          </div>
        </Dialog>
      )}
    </article>
  );
}
