import { useState } from "react";
import { useApiResource } from "../../../platform/useApiResource";
import { Dialog } from "../../../shared/ui/Dialog";
import { wealthApi } from "../api";
import { dateLabel, money, tr, typeLabel } from "../i18n";
import type { ReportSummary } from "../types";
import { LoadState, Metrics } from "./common";
export function History({
  history,
  onOpen,
}: {
  history: ReportSummary[];
  onOpen: (id: string) => void;
}) {
  const [count, setCount] = useState(20);
  return (
    <section className="wealth-panel">
      <div className="wealth-history-list">
        {[...history]
          .reverse()
          .slice(0, count)
          .map((r) => (
            <button
              key={r.id}
              className="wealth-history-row"
              aria-label={tr("open_report", { date: dateLabel(r.as_of) })}
              onClick={() => onOpen(r.id)}
            >
              <span>
                <strong>{dateLabel(r.as_of)}</strong>
                <small>
                  {r.note || tr("revision", { version: r.revision })}
                </small>
              </span>
              <span>
                <strong>{money(r.net_cents)}</strong>
                <small>{tr("net")}</small>
              </span>
            </button>
          ))}
        {!history.length && <p>{tr("empty_body")}</p>}
      </div>
      {count < history.length && (
        <button className="text-button" onClick={() => setCount((v) => v + 20)}>
          {tr("more")}
        </button>
      )}
    </section>
  );
}
export function ReportDialog({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState(id);
  const report = useApiResource(
    (signal) => wealthApi.report(selected, signal),
    [selected],
  );
  const revisions = useApiResource(
    (signal) =>
      report.data
        ? wealthApi.revisions(report.data.as_of, signal)
        : Promise.resolve([]),
    [report.data?.as_of],
  );
  return (
    <Dialog
      title={
        report.data
          ? tr("report", { date: dateLabel(report.data.as_of) })
          : tr("history")
      }
      wide
      onClose={onClose}
      initialFocus="close"
    >
      <div className="wealth-dialog-body">
        <LoadState {...report} />
        {report.data && (
          <>
            <p className="wealth-report-net">
              {tr("net")} <strong>{money(report.data.net_cents)}</strong>
            </p>
            <Metrics value={report.data} />
            <div
              className="wealth-table-scroll"
              tabIndex={0}
              role="region"
              aria-label={tr("snippet_entries")}
            >
              <table>
                <thead>
                  <tr>
                    <th>{tr("name")}</th>
                    <th>{tr("type")}</th>
                    <th>{tr("balance")}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.data.entries.map((e) => (
                    <tr key={e.id}>
                      <td>
                        {e.name}
                        <small>{tr(e.kind)}</small>
                      </td>
                      <td>{typeLabel(e)}</td>
                      <td>{money(e.balance_cents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!report.data.entries.length && <p>{tr("report_empty")}</p>}
            <p className="wealth-note">{report.data.note}</p>
            <LoadState {...revisions} />
            {revisions.data && revisions.data.length > 1 && (
              <label>
                {tr("revisions")}
                <select
                  value={selected}
                  onChange={(e) => setSelected(e.target.value)}
                >
                  {revisions.data.map((r) => (
                    <option key={r.id} value={r.id}>
                      {tr("revision", { version: r.revision })} ·{" "}
                      {money(r.net_cents)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}
export function ScheduleDialog({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const resource = useApiResource(
      (signal) => wealthApi.schedule(id, signal),
      [id],
    ),
    [count, setCount] = useState(24);
  return (
    <Dialog title={tr("schedule")} wide onClose={onClose} initialFocus="close">
      <div className="wealth-dialog-body">
        <p className="wealth-info">{tr("schedule_hint")}</p>
        <LoadState {...resource} />
        {resource.data && (
          <>
            {resource.data.installments.length ? (
              <div
                className="wealth-table-scroll"
                tabIndex={0}
                role="region"
                aria-label={tr("schedule")}
              >
                <table>
                  <thead>
                    <tr>
                      {(
                        [
                          "due_on",
                          "payment_short",
                          "interest",
                          "principal",
                          "remaining_short",
                        ] as const
                      ).map((k) => (
                        <th key={k}>{tr(k)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {resource.data.installments.slice(0, count).map((i) => (
                      <tr key={i.on}>
                        <td>{dateLabel(i.on)}</td>
                        <td>{money(i.payment_cents)}</td>
                        <td>{money(i.interest_cents)}</td>
                        <td>{money(i.principal_cents)}</td>
                        <td>{money(i.remaining_cents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>{tr("schedule_empty")}</p>
            )}
            {count < resource.data.installments.length && (
              <button
                className="text-button"
                onClick={() => setCount((v) => v + 24)}
              >
                {tr("more")}
              </button>
            )}
            {resource.data.truncated && <p>{tr("truncated")}</p>}
          </>
        )}
      </div>
    </Dialog>
  );
}
