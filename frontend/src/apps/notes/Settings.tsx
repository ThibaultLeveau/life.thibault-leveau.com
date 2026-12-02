import notices from "./third-party-notices.txt?url";
import { useEffect, useRef, useState } from "react";
import type { SettingsPanelProps } from "../../platform/applications/definition";
import { useApiResource } from "../../platform/useApiResource";
import { ErrorMessage } from "../../shared/ui/Dialog";
import { notesApi } from "./api";
import { tr } from "./i18n";
import type { NotesState, Preferences } from "./types";
import "./styles.css";
export function Settings(props: SettingsPanelProps) {
  const resource = useApiResource(notesApi.state, []);
  return (
    <div className="notes-settings">
      <ErrorMessage message={resource.error} />
      {resource.error && (
        <button className="secondary-button" onClick={resource.reload}>
          {tr("retry")}
        </button>
      )}
      {resource.loading && <p role="status">{tr("loading")}</p>}
      {resource.data && <PreferencesForm initial={resource.data} {...props} />}
    </div>
  );
}
function PreferencesForm({
  initial,
  onDirty,
  onBusy,
}: SettingsPanelProps & { initial: NotesState }) {
  const [values, setValues] = useState(initial.preferences),
    [base, setBase] = useState(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  const alive = useRef(true),
    pending = useRef(false);
  const dirty = JSON.stringify(values) !== JSON.stringify(base.preferences);
  useEffect(() => {
    onDirty(dirty);
  }, [dirty, onDirty]);
  useEffect(() => {
    onBusy(busy);
  }, [busy, onBusy]);
  useEffect(
    () => () => {
      alive.current = false;
      onDirty(false);
      onBusy(false);
    },
    [],
  );
  return (
    <form
      className="notes-settings-form"
      onSubmit={async (event) => {
        event.preventDefault();
        if (pending.current) return;
        pending.current = true;
        setBusy(true);
        setError("");
        setSaved(false);
        try {
          const result = await notesApi.preferences(base.version, values);
          if (alive.current) {
            setBase(result);
            setValues(result.preferences);
            setSaved(true);
            onDirty(false);
          }
        } catch (e) {
          if (alive.current && (e as Error).name !== "AbortError")
            setError((e as Error).message);
        } finally {
          pending.current = false;
          if (alive.current) setBusy(false);
        }
      }}
    >
      <h3>{tr("settings_title")}</h3>
      <p className="muted">{tr("settings_help")}</p>
      <label>
        {tr("font")}
        <select
          aria-label={tr("font")}
          disabled={busy}
          value={values.font}
          onChange={(e) =>
            setValues({
              ...values,
              font: e.target.value as Preferences["font"],
            })
          }
        >
          {(["sans", "serif", "mono"] as const).map((font) => (
            <option value={font} key={font}>
              {tr(font)}
            </option>
          ))}
        </select>
      </label>
      <label className="notes-checkbox">
        <input
          type="checkbox"
          disabled={busy}
          checked={values.full_width}
          onChange={(e) =>
            setValues({ ...values, full_width: e.target.checked })
          }
        />
        {tr("full_width")}
      </label>
      <label>
        {tr("sort")}
        <select
          aria-label={tr("sort")}
          disabled={busy}
          value={values.sort}
          onChange={(e) =>
            setValues({
              ...values,
              sort: e.target.value as Preferences["sort"],
            })
          }
        >
          {(["manual", "updated", "title"] as const).map((sort) => (
            <option value={sort} key={sort}>
              {tr(sort)}
            </option>
          ))}
        </select>
      </label>
      <p className="muted">
        {tr("storage", { used: (base.image_bytes / 1024 / 1024).toFixed(1) })}
      </p>
      <ErrorMessage message={error} />
      {error && (
        <button
          type="button"
          className="secondary-button"
          onClick={async () => {
            try {
              const state = await notesApi.state();
              if (alive.current) {
                setBase(state);
                setError("");
              }
            } catch (e) {
              if (alive.current) setError((e as Error).message);
            }
          }}
        >
          {tr("retry")}
        </button>
      )}
      {saved && <p role="status">{tr("preferences_saved")}</p>}
      <button
        type="submit"
        className="primary-button"
        disabled={!dirty || busy}
      >
        {tr(busy ? "saving" : "save")}
      </button>
      <a
        className="notes-license-link"
        href={notices}
        target="_blank"
        rel="noreferrer"
      >
        {tr("licenses")}
      </a>
    </form>
  );
}
