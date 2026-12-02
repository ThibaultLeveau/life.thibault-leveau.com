import { useState } from "react";
import { ApplicationMark } from "../../../shared/ui/ApplicationMark";
import { Icon } from "../../../shared/ui/Icon";
import { useApiResource } from "../../../platform/useApiResource";
import { wealthApi } from "../api";
import { tr, dateLabel, money, typeLabel } from "../i18n";
import type { WealthState } from "../types";
import { Allocation, Evolution } from "./Charts";
import { LoadState, Metrics } from "./common";
export function Overview({
  state,
  onEntry,
  onSchedule,
}: {
  state: WealthState;
  onEntry: () => void;
  onSchedule: (id: string) => void;
}) {
  const [selected, setSelected] = useState(state.history.at(-1)?.id ?? "");
  const current =
    state.history.find((r) => r.id === selected) ?? state.history.at(-1);
  const report = useApiResource(
    (signal) =>
      current ? wealthApi.report(current.id, signal) : Promise.resolve(null),
    [current?.id],
  );
  if (!current)
    return (
      <section className="wealth-empty">
        <span className="wealth-empty-icon">
          <ApplicationMark icon="wallet" size={64} />
        </span>
        <p className="eyebrow">{tr("first_report")}</p>
        <h2>{tr("empty_title")}</h2>
        <p>{tr("empty_body")}</p>
        <button className="primary-button" onClick={onEntry}>
          <Icon name="plus" />
          {tr("entry")}
        </button>
      </section>
    );
  const previous =
    state.history[state.history.findIndex((r) => r.id === current.id) - 1];
  return (
    <>
      <div className="wealth-summary">
        <section className="wealth-hero">
          <div className="wealth-hero-toolbar">
            <p className="eyebrow">{tr("net")}</p>
            <label>
              <span className="sr-only">{tr("selected")}</span>
              <select
                aria-label={tr("selected")}
                value={current.id}
                onChange={(e) => setSelected(e.target.value)}
              >
                {[...state.history].reverse().map((r) => (
                  <option key={r.id} value={r.id}>
                    {dateLabel(r.as_of)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <h2>{money(current.net_cents)}</h2>
          <p>{tr("net_formula")}</p>
          <div className="wealth-hero-bottom">
            <div className="wealth-change">
              <strong>
                {previous
                  ? `${current.net_cents >= previous.net_cents ? "+" : ""}${money(current.net_cents - previous.net_cents)}`
                  : "—"}
              </strong>
              <span>{tr(previous ? "change" : "first_report")}</span>
            </div>
            <span
              className="wealth-confirmed"
              title={tr("confirmed", { date: dateLabel(current.as_of) })}
            >
              <Icon name="check" size={16} />
              {tr("confirmed_short")}
            </span>
          </div>
        </section>
        <Metrics value={current} />
      </div>
      <div className="wealth-charts">
        <Evolution
          history={state.history}
          selected={current.id}
          onSelect={setSelected}
        />
        <div>
          <LoadState {...report} />
          {report.data && <Allocation entries={report.data.entries} />}
        </div>
      </div>
      <p className="wealth-caption">{tr("variation_hint")}</p>
      {report.data && (
        <div className="wealth-accounts-grid">
          {(["account", "debt"] as const).map((kind) => (
            <section key={kind} className="wealth-panel">
              <header className="wealth-panel-heading">
                <h2>{tr(kind === "account" ? "accounts" : "debts")}</h2>
                <Icon name={kind === "account" ? "wallet" : "calendar"} />
              </header>
              {report
                .data!.entries.filter((e) => e.kind === kind)
                .map((e) => (
                  <div className="wealth-balance-row" key={e.id}>
                    <span>
                      <strong>{e.name}</strong>
                      <small>{typeLabel(e)}</small>
                    </span>
                    <strong>{money(e.balance_cents)}</strong>
                    {e.schedule &&
                      state.items.some((i) => i.id === e.id && !i.archived) &&
                      current.id === state.history.at(-1)?.id && (
                        <button
                          className="icon-button"
                          aria-label={`${tr("schedule")} · ${e.name}`}
                          onClick={() => onSchedule(e.id)}
                        >
                          <Icon name="calendar" />
                        </button>
                      )}
                  </div>
                ))}
              {!report.data!.entries.some((e) => e.kind === kind) && (
                <p className="muted">—</p>
              )}
            </section>
          ))}
        </div>
      )}
    </>
  );
}
