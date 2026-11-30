import { ErrorMessage } from "../../../shared/ui/Dialog";
import { tr, money } from "../i18n";
import type { Totals } from "../types";
export function LoadState({
  loading,
  error,
  reload,
}: {
  loading: boolean;
  error: string;
  reload: () => void;
}) {
  return (
    <>
      {loading && (
        <p role="status" className="muted">
          {tr("loading")}
        </p>
      )}
      <ErrorMessage message={error} />
      {error && (
        <button className="secondary-button" onClick={reload}>
          {tr("retry")}
        </button>
      )}
    </>
  );
}
export function Metrics({ value }: { value: Totals }) {
  return (
    <dl className="wealth-metrics">
      {(
        [
          ["assets", "assets_cents"],
          ["debts", "debts_cents"],
          ["savings", "savings_cents"],
        ] as const
      ).map(([label, key]) => (
        <div key={key}>
          <dt>{tr(label)}</dt>
          <dd>{money(value[key])}</dd>
          {label === "savings" && <small>{tr("savings_hint")}</small>}
        </div>
      ))}
    </dl>
  );
}
