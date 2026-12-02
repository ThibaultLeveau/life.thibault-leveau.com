import { useCallback, useEffect, useRef, useState } from "react";
import type { SettingsPanelProps } from "../../../platform/applications/definition";
import { useApiAction, useApiResource } from "../../../platform/useApiResource";
import { Dialog, ErrorMessage } from "../../../shared/ui/Dialog";
import { Icon } from "../../../shared/ui/Icon";
import { wealthApi } from "../api";
import { amount, cents, dateLabel, money, tr } from "../i18n";
import type {
  Entry,
  Item,
  Kind,
  Report,
  ReportInput,
  WealthState,
} from "../types";
import { LoadState } from "./common";
import { TypeEditor } from "./TypeEditor";
interface Draft {
  id: string;
  name: string;
  type_id: string;
  kind: Kind;
  balance: string;
  payment: string;
  rate: string;
  first: string;
  manual: boolean;
}
function draft(item: Item): Draft {
  return {
    id: item.id,
    name: item.name,
    type_id: item.type_id,
    kind: item.kind,
    balance: amount(item.balance_cents),
    payment: item.schedule ? amount(item.schedule.payment_cents) : "",
    rate: item.schedule ? amount(item.schedule.annual_rate_bps) : "0",
    first: item.schedule?.first_payment_on ?? item.balance_date,
    manual: false,
  };
}
export function EntryEditor({
  state: initial,
  onSaved,
  onCancel,
  onReload,
  onDirty,
  onBusy,
}: SettingsPanelProps & {
  state: WealthState;
  onSaved: (r: Report) => void;
  onCancel: () => void;
  onReload: () => void;
}) {
  const [state, setState] = useState(initial),
    [rows, setRows] = useState(() =>
      initial.items.filter((i) => !i.archived).map(draft),
    ),
    [removed, setRemoved] = useState<Draft[]>([]),
    [date, setDate] = useState(initial.today),
    [note, setNote] = useState(""),
    [dirty, setDirty] = useState(false),
    [error, setError] = useState(""),
    [typesOpen, setTypesOpen] = useState(false),
    [typesDirty, setTypesDirty] = useState(false),
    [typesBusy, setTypesBusy] = useState(false);
  const action = useApiAction();
  const projection = useApiResource(
    (signal) => wealthApi.projection(date, signal),
    [date, state.version],
  );
  const submitted = useRef<{ fingerprint: string; request_id: string } | null>(
    null,
  );
  useEffect(() => {
    onDirty(dirty || typesDirty);
    return () => onDirty(false);
  }, [dirty, typesDirty, onDirty]);
  useEffect(() => {
    onBusy(action.busy || typesBusy);
    return () => onBusy(false);
  }, [action.busy, typesBusy, onBusy]);
  const typeDirty = useCallback((v: boolean) => setTypesDirty(v), []),
    typeBusy = useCallback((v: boolean) => setTypesBusy(v), []);
  const projected = (row: Draft) =>
    projection.data?.items.find((i) => i.id === row.id);
  const value = (row: Draft) =>
    !row.manual && projected(row)
      ? amount(projected(row)!.balance_cents)
      : row.balance;
  function change(id: string, patch: Partial<Draft>) {
    setDirty(true);
    setRows((rs) =>
      rs.map((r) => (r.id === id ? { ...r, balance: value(r), ...patch } : r)),
    );
  }
  function add(kind: Kind) {
    const type = state.types.find((t) => t.kind === kind);
    if (!type) return;
    setDirty(true);
    setRows((rs) => [
      ...rs,
      {
        id: crypto.randomUUID(),
        kind,
        type_id: type.id,
        name: "",
        balance: "",
        payment: "",
        rate: "0",
        first: date,
        manual: true,
      },
    ]);
  }
  function restore(item: Item) {
    const row = draft(item);
    if (!state.types.some((t) => t.id === row.type_id)) {
      const type = state.types.find((t) => t.kind === row.kind);
      if (!type) return;
      row.type_id = type.id;
      row.manual = true;
    }
    setDirty(true);
    setRows((rs) => [...rs, row]);
  }
  async function submit() {
    setError("");
    const entries: Entry[] = [];
    for (const row of rows) {
      const balance = cents(value(row)),
        type = state.types.find((t) => t.id === row.type_id),
        payment = cents(row.payment),
        rate = cents(row.rate);
      if (
        balance === null ||
        !type ||
        (row.kind === "debt" && balance < 0) ||
        (type.category === "monthly" &&
          (payment === null ||
            payment <= 0 ||
            rate === null ||
            rate < 0 ||
            rate > 5000))
      ) {
        setError(tr("invalid_amount"));
        return;
      }
      entries.push({
        id: row.id,
        name: row.name,
        type_id: row.type_id,
        balance_cents: balance,
        schedule:
          type.category === "monthly"
            ? {
                payment_cents: payment!,
                annual_rate_bps: rate!,
                first_payment_on: row.first,
              }
            : null,
      });
    }
    const body = {
      expected_version: state.version,
      as_of: date,
      note,
      entries,
      removed_ids: removed
        .filter((r) => state.items.some((i) => i.id === r.id && !i.archived))
        .map((r) => r.id),
    };
    const fingerprint = JSON.stringify(body);
    if (submitted.current?.fingerprint !== fingerprint)
      submitted.current = { fingerprint, request_id: crypto.randomUUID() };
    const payload: ReportInput = {
      ...body,
      request_id: submitted.current.request_id,
    };
    await action.run(
      () => wealthApi.saveReport(payload),
      (report) => {
        setDirty(false);
        onDirty(false);
        onSaved(report);
      },
    );
  }
  const total = rows.reduce(
    (sum, r) => sum + (r.kind === "debt" ? -1 : 1) * (cents(value(r)) ?? 0),
    0,
  );
  const busy = action.busy || typesBusy;
  return (
    <>
      <form
        className="wealth-editor"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="wealth-entry-date">
          <label>
            {tr("date")}
            <input
              type="date"
              required
              min={state.history.at(-1)?.as_of ?? "1900-01-01"}
              max={state.today}
              value={date}
              onChange={(e) => {
                if (e.target.value) {
                  setDate(e.target.value);
                  setDirty(true);
                }
              }}
              disabled={busy}
            />
          </label>
          <button
            type="button"
            className="secondary-button"
            aria-label={tr("manage_types")}
            disabled={busy}
            onClick={() => setTypesOpen(true)}
          >
            <Icon name="settings" />
            <span className="wealth-types-label">{tr("manage_types")}</span>
            <span className="wealth-types-short" aria-hidden="true">
              {tr("types_short")}
            </span>
          </button>
        </div>
        {state.history.some((r) => r.as_of === date) && (
          <p className="wealth-info">{tr("same_date")}</p>
        )}
        <LoadState {...projection} />
        <ErrorMessage message={error || action.error} />
        {action.error && (
          <p>
            {tr("conflict_help")}{" "}
            <button type="button" className="text-button" onClick={onReload}>
              {tr("reload")}
            </button>
          </p>
        )}
        <fieldset disabled={busy}>
          {(["account", "debt"] as const).map((kind) => (
            <section className="wealth-entry-group" key={kind}>
              <header>
                <h2>{tr(kind === "account" ? "accounts" : "debts")}</h2>
                <span>{rows.filter((r) => r.kind === kind).length}</span>
              </header>
              {kind === "debt" &&
                rows.some((row) =>
                  state.types.some(
                    (type) =>
                      type.id === row.type_id && type.category === "monthly",
                  ),
                ) && (
                  <p className="wealth-info">
                    <Icon name="info" />
                    {tr("estimates_hint")}
                  </p>
                )}
              {rows
                .filter((r) => r.kind === kind)
                .map((row) => {
                  const type = state.types.find((t) => t.id === row.type_id),
                    previous = state.items.find((i) => i.id === row.id),
                    estimate = projected(row);
                  return (
                    <div
                      className="wealth-entry-row"
                      key={row.id}
                      data-testid="wealth-entry-row"
                    >
                      <div className="wealth-entry-fields">
                        <label>
                          {tr("name")}
                          <input
                            required
                            maxLength={120}
                            value={row.name}
                            autoComplete="off"
                            onChange={(e) =>
                              change(row.id, { name: e.target.value })
                            }
                          />
                        </label>
                        <label>
                          {tr("type")}
                          <select
                            aria-label={tr("type")}
                            value={row.type_id}
                            onChange={(e) =>
                              change(row.id, {
                                type_id: e.target.value,
                                manual: true,
                              })
                            }
                          >
                            {state.types
                              .filter((t) => t.kind === kind)
                              .map((t) => (
                                <option value={t.id} key={t.id}>
                                  {t.name}
                                </option>
                              ))}
                          </select>
                        </label>
                        <label className="wealth-amount-field">
                          {tr(kind === "account" ? "balance" : "remaining")}
                          <input
                            inputMode="decimal"
                            required
                            value={value(row)}
                            placeholder="0,00"
                            onChange={(e) =>
                              change(row.id, {
                                balance: e.target.value,
                                manual: true,
                              })
                            }
                          />
                        </label>
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={tr("remove", {
                            name: row.name || tr(kind),
                          })}
                          onClick={() => {
                            setDirty(true);
                            setRemoved((rs) => [
                              ...rs,
                              { ...row, balance: value(row) },
                            ]);
                            setRows((rs) => rs.filter((r) => r.id !== row.id));
                          }}
                        >
                          <Icon name="trash" />
                        </button>
                      </div>
                      {previous && (
                        <p className="wealth-last-value">
                          {tr("last_balance", {
                            value: money(previous.balance_cents),
                            date: dateLabel(previous.balance_date),
                          })}
                          {estimate?.estimated && (
                            <span className="wealth-estimate">
                              {row.manual
                                ? tr("manual")
                                : tr("estimated", { count: estimate.payments })}
                            </span>
                          )}
                          {row.manual && estimate?.estimated && (
                            <button
                              type="button"
                              className="text-button"
                              onClick={() => change(row.id, { manual: false })}
                            >
                              {tr("use_estimate")}
                            </button>
                          )}
                        </p>
                      )}
                      {type?.category === "monthly" && (
                        <details
                          className="wealth-schedule-fields"
                          open={!previous?.schedule}
                        >
                          <summary>
                            <Icon name="repeat" />
                            {tr("schedule")}
                            {row.payment && ` · ${row.payment} €`}
                          </summary>
                          <div>
                            <label>
                              {tr("payment")}
                              <input
                                inputMode="decimal"
                                required
                                value={row.payment}
                                onChange={(e) =>
                                  change(row.id, {
                                    payment: e.target.value,
                                    manual: true,
                                  })
                                }
                              />
                            </label>
                            <label>
                              {tr("rate")}
                              <input
                                inputMode="decimal"
                                required
                                value={row.rate}
                                onChange={(e) =>
                                  change(row.id, {
                                    rate: e.target.value,
                                    manual: true,
                                  })
                                }
                              />
                            </label>
                            <label>
                              {tr("first_payment")}
                              <input
                                type="date"
                                min="1900-01-01"
                                max="2199-12-31"
                                required
                                value={row.first}
                                onChange={(e) =>
                                  change(row.id, {
                                    first: e.target.value,
                                    manual: true,
                                  })
                                }
                              />
                            </label>
                          </div>
                          <p className="muted">{tr("schedule_hint")}</p>
                        </details>
                      )}
                    </div>
                  );
                })}
              <button
                type="button"
                className="wealth-add-row"
                disabled={
                  rows.length >= 200 ||
                  !state.types.some((t) => t.kind === kind)
                }
                onClick={() => add(kind)}
              >
                <Icon name="plus" />
                {tr(kind === "account" ? "add_account" : "add_debt")}
              </button>
              {!state.types.some((t) => t.kind === kind) && (
                <p>{tr("no_type")}</p>
              )}
            </section>
          ))}
          {removed.length > 0 && (
            <section className="wealth-removed">
              <h3>{tr("removed")}</h3>
              <p>{tr("remove_hint")}</p>
              {removed.map((r) => (
                <div key={r.id}>
                  <span>{r.name || tr(r.kind)}</span>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => {
                      setDirty(true);
                      setRows((rs) => [...rs, r]);
                      setRemoved((rs) => rs.filter((x) => x.id !== r.id));
                    }}
                  >
                    {tr("undo")}
                  </button>
                </div>
              ))}
            </section>
          )}
          {state.items.some(
            (i) => i.archived && !rows.some((r) => r.id === i.id),
          ) && (
            <details className="wealth-archives">
              <summary>{tr("archives")}</summary>
              {state.items
                .filter(
                  (i) =>
                    i.archived &&
                    !rows.some((r) => r.id === i.id) &&
                    !removed.some((r) => r.id === i.id),
                )
                .map((i) => (
                  <div className="wealth-balance-row" key={i.id}>
                    <span>{i.name}</span>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => restore(i)}
                      disabled={!state.types.some((t) => t.kind === i.kind)}
                    >
                      {tr("restore")}
                    </button>
                  </div>
                ))}
            </details>
          )}
          <p className="wealth-caption">{tr("negative_hint")}</p>
          <label>
            {tr("note")}
            <textarea
              rows={2}
              maxLength={1000}
              value={note}
              placeholder={tr("note_placeholder")}
              onChange={(e) => {
                setNote(e.target.value);
                setDirty(true);
              }}
            />
          </label>
        </fieldset>
        <footer className="wealth-editor-footer">
          <div>
            <span>
              {tr("preview")} · {tr("net")}
            </span>
            <strong>{money(total)}</strong>
          </div>
          <div className="wealth-form-actions">
            <button
              type="button"
              className="secondary-button"
              disabled={busy}
              onClick={onCancel}
            >
              {tr("cancel")}
            </button>
            <button
              className="primary-button"
              disabled={
                busy ||
                projection.loading ||
                !!projection.error ||
                (!rows.length && !removed.length)
              }
            >
              {tr(action.busy ? "saving" : "save")}
            </button>
          </div>
        </footer>
      </form>
      {typesOpen && (
        <Dialog
          title={tr("settings")}
          wide
          onClose={() => {
            if (!typesBusy && (!typesDirty || window.confirm(tr("unsaved"))))
              setTypesOpen(false);
          }}
        >
          <div className="wealth-dialog-body">
            <TypeEditor
              state={state}
              draftTypes={rows.map((r) => r.type_id)}
              onDirty={typeDirty}
              onBusy={typeBusy}
              onSaved={(value) => {
                setState(value);
                setTypesOpen(false);
              }}
            />
          </div>
        </Dialog>
      )}
    </>
  );
}
