import { useEffect, useState } from "react";
import { useApiAction } from "../../../platform/useApiResource";
import { Dialog, ErrorMessage } from "../../../shared/ui/Dialog";
import { agendaApi } from "../api";
import { tr, weekday } from "../i18n";
import type { EntryFields, Fields, Occurrence, Resource } from "../types";

const days = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;
const clean = (value: EntryFields): EntryFields => ({
  title: value.title,
  kind: value.kind,
  date: value.date,
  start_time: value.start_time.slice(0, 5),
  end_time: value.end_time.slice(0, 5),
  timezone: value.timezone,
  recurrence: value.recurrence,
});

export function EntryEditor({
  occurrence,
  initial,
  planned,
  onSaved,
  onClose,
  onDirty,
  onBusy,
}: {
  occurrence?: Occurrence;
  initial: EntryFields;
  planned?: Resource;
  onSaved: (date: string) => void;
  onClose: () => void;
  onDirty: (value: boolean) => void;
  onBusy: (value: boolean) => void;
}) {
  const [scope, setScope] = useState<"occurrence" | "series">(
    occurrence?.series.recurrence || occurrence?.exception
      ? "occurrence"
      : "series",
  );
  const [value, setValue] = useState(() => clean(initial));
  const [baseline, setBaseline] = useState(() =>
    JSON.stringify(clean(initial)),
  );
  const [id] = useState(() => crypto.randomUUID());
  const action = useApiAction();
  const dirty = JSON.stringify(value) !== baseline;
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);
  useEffect(() => {
    onBusy(action.busy);
    return () => onBusy(false);
  }, [action.busy, onBusy]);
  function close() {
    if (!action.busy && (!dirty || window.confirm(tr("unsaved")))) onClose();
  }
  function changeScope(next: "occurrence" | "series") {
    if (dirty && !window.confirm(tr("unsaved"))) return;
    const nextValue = clean(next === "series" ? occurrence!.series : initial);
    setScope(next);
    setValue(nextValue);
    setBaseline(JSON.stringify(nextValue));
  }
  const set = <K extends keyof EntryFields>(key: K, next: EntryFields[K]) =>
    setValue((v) => ({ ...v, [key]: next }));
  return (
    <Dialog title={tr(occurrence ? "edit" : "new")} onClose={close}>
      <form
        className="stack-form dialog-body agenda-editor"
        onSubmit={(e) => {
          e.preventDefault();
          void action.run(
            async () => {
              if (!occurrence)
                return agendaApi.create(id, value, planned ? [planned.id] : []);
              if (scope === "series")
                return agendaApi.update(occurrence.series, value);
              const { recurrence: _, ...fields } = value;
              return agendaApi.editOccurrence(occurrence, fields as Fields);
            },
            (result) => {
              onDirty(false);
              onSaved(result.date);
            },
          );
        }}
      >
        {(occurrence?.series.recurrence || occurrence?.exception) && (
          <label>
            {tr("scope")}
            <select
              value={scope}
              disabled={action.busy}
              onChange={(e) => changeScope(e.target.value as typeof scope)}
            >
              <option value="occurrence">{tr("occurrence")}</option>
              <option value="series">{tr("series")}</option>
            </select>
          </label>
        )}
        <label>
          {tr("title")}
          <input
            autoComplete="off"
            required
            maxLength={200}
            value={value.title}
            disabled={action.busy}
            onChange={(e) => set("title", e.target.value)}
          />
        </label>
        <label>
          {tr("type")}
          <select
            value={value.kind}
            disabled={action.busy || !!planned}
            onChange={(e) => set("kind", e.target.value as Fields["kind"])}
          >
            <option value="work">{tr("work")}</option>
            <option value="appointment">{tr("appointment")}</option>
          </select>
        </label>
        <label>
          {tr("date")}
          <input
            type="date"
            min="1900-01-01"
            max="9998-12-31"
            required
            value={value.date}
            disabled={action.busy}
            onChange={(e) => set("date", e.target.value)}
          />
        </label>
        <div className="form-grid">
          <label>
            {tr("start")}
            <input
              type="time"
              step={60}
              required
              value={value.start_time}
              disabled={action.busy}
              onChange={(e) => set("start_time", e.target.value)}
            />
          </label>
          <label>
            {tr("end")}
            <input
              type="time"
              step={60}
              required
              value={value.end_time}
              disabled={action.busy}
              onChange={(e) => set("end_time", e.target.value)}
            />
          </label>
        </div>
        <label>
          {tr("timezone")}
          <input
            required
            maxLength={100}
            value={value.timezone}
            disabled={action.busy}
            onChange={(e) => set("timezone", e.target.value)}
          />
        </label>
        {scope === "series" && (
          <>
            <label>
              {tr("repeat")}
              <select
                value={value.recurrence?.frequency ?? "never"}
                disabled={action.busy}
                onChange={(e) =>
                  set(
                    "recurrence",
                    e.target.value === "never"
                      ? null
                      : {
                          frequency: e.target.value as
                            | "daily"
                            | "weekly"
                            | "monthly",
                          weekdays:
                            e.target.value === "weekly"
                              ? [weekday(value.date)]
                              : [],
                          until: value.recurrence?.until ?? null,
                        },
                  )
                }
              >
                {(["never", "daily", "weekly", "monthly"] as const).map((f) => (
                  <option key={f} value={f}>
                    {tr(f)}
                  </option>
                ))}
              </select>
            </label>
            {value.recurrence?.frequency === "weekly" && (
              <fieldset className="agenda-weekdays">
                <legend>{tr("weekdays")}</legend>
                {days.map((day, index) => (
                  <label key={day}>
                    <input
                      type="checkbox"
                      disabled={action.busy}
                      checked={value.recurrence!.weekdays.includes(index)}
                      onChange={(e) =>
                        set("recurrence", {
                          ...value.recurrence!,
                          weekdays: e.target.checked
                            ? [...value.recurrence!.weekdays, index].sort()
                            : value.recurrence!.weekdays.filter(
                                (d) => d !== index,
                              ),
                        })
                      }
                    />
                    {tr(day)}
                  </label>
                ))}
              </fieldset>
            )}
            {value.recurrence && (
              <>
                <label className="agenda-check">
                  <input
                    type="checkbox"
                    checked={!value.recurrence.until}
                    disabled={action.busy}
                    onChange={(e) =>
                      set("recurrence", {
                        ...value.recurrence!,
                        until: e.target.checked ? null : value.date,
                      })
                    }
                  />
                  {tr("no_end")}
                </label>
                {value.recurrence.until !== null && (
                  <label>
                    {tr("until")}
                    <input
                      type="date"
                      required
                      min={value.date}
                      max="9998-12-31"
                      value={value.recurrence.until}
                      disabled={action.busy}
                      onChange={(e) =>
                        set("recurrence", {
                          ...value.recurrence!,
                          until: e.target.value,
                        })
                      }
                    />
                  </label>
                )}
                <p className="muted small-text">{tr("rule_hint")}</p>
              </>
            )}
            {occurrence && (
              <p className="muted small-text">{tr("series_hint")}</p>
            )}
          </>
        )}
        {planned && (
          <p className="agenda-callout">
            <strong>{planned.title}</strong>
            <br />
            {tr("initial_task")}
          </p>
        )}
        <ErrorMessage message={action.error} />
        <div className="dialog-actions">
          <button
            type="button"
            className="secondary-button"
            disabled={action.busy}
            onClick={close}
          >
            {tr("cancel")}
          </button>
          <button className="primary-button" disabled={action.busy}>
            {tr("save")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
