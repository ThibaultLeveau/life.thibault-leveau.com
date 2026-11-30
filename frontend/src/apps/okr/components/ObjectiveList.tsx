import { Icon } from "../../../shared/ui/Icon";
import { number, tr } from "../i18n";
import type { Objective } from "../types";

export function ObjectiveList({
  objectives,
  onOpen,
}: {
  objectives: Objective[];
  onOpen: (id: string) => void;
}) {
  return (
    <ul className="okr-list" aria-label={tr("list_view")}>
      {objectives.map((o) => (
        <li key={o.id}>
          <button
            className="okr-list-row"
            onClick={() => onOpen(o.id)}
            aria-label={tr("card_open", { title: o.title })}
            aria-describedby={`okr-summary-${o.id} ${o.key_results.length || o.status === "done" ? `okr-progress-${o.id}` : ""}`}
          >
            <span
              className={"okr-status-dot is-" + o.status}
              aria-hidden="true"
            />
            <span className="okr-list-content">
              <strong>{o.title}</strong>
              <span id={`okr-summary-${o.id}`}>
                {tr(o.domain)} · {tr(o.status)}
              </span>
            </span>
            {(o.key_results.length > 0 || o.status === "done") && (
              <span className="okr-list-progress" id={`okr-progress-${o.id}`}>
                {number(Math.round(o.progress))} %
              </span>
            )}
            <Icon name="chevron" size={16} />
          </button>
        </li>
      ))}
    </ul>
  );
}
