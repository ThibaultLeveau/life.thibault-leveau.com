import { useRef } from "react";
import { tr } from "../i18n";
import { statuses, type Horizon, type Objective, type Status } from "../types";
import { ObjectiveCard } from "./ObjectiveCard";

export function ObjectiveBoard({
  objectives,
  all,
  horizon,
  today,
  quarter,
  busy,
  compact = false,
  onOpen,
  onMove,
}: {
  objectives: Objective[];
  all: Objective[];
  horizon: Horizon;
  today: string;
  quarter?: string;
  busy: boolean;
  compact?: boolean;
  onOpen: (id: string) => void;
  onMove: (o: Objective, status: Status, position?: number) => void;
}) {
  const drag = useRef<string | null>(null);
  return (
    <div
      className="okr-board"
      role="region"
      aria-label={tr("kanban_view")}
      tabIndex={0}
    >
      {statuses.map((status) => {
        const column = objectives.filter((o) => o.status === status);
        // Positions belong to the whole horizon/status, including filtered goals.
        const fullColumn = all.filter(
          (o) => !o.archived_at && o.horizon === horizon && o.status === status,
        );
        const indexOf = (neighbor?: Objective) =>
          neighbor
            ? fullColumn.findIndex((o) => o.id === neighbor.id)
            : undefined;
        function drop(before?: Objective) {
          const o = objectives.find((o) => o.id === drag.current);
          drag.current = null;
          if (o && o.id !== before?.id && !busy) {
            const remaining = fullColumn.filter((item) => item.id !== o.id);
            const position = before
              ? remaining.findIndex((item) => item.id === before.id)
              : remaining.length;
            onMove(o, status, position);
          }
        }
        return (
          <section
            key={status}
            className={`okr-column is-${status}`}
            aria-label={tr(status)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              drop();
            }}
          >
            <header>
              <h2>
                <span />
                {tr(status)}
              </h2>
              <span>{column.length}</span>
            </header>
            {column.map((o, i) => (
              <ObjectiveCard
                key={o.id}
                objective={o}
                parent={all.find((p) => p.id === o.parent_id)}
                today={today}
                quarter={quarter}
                busy={busy}
                compact={compact}
                onOpen={() => onOpen(o.id)}
                onMove={(target, pos) => onMove(o, target, pos)}
                onDrag={(id) => {
                  drag.current = id;
                }}
                onDragEnd={() => {
                  drag.current = null;
                }}
                onDrop={() => drop(o)}
                up={indexOf(column[i - 1])}
                down={indexOf(column[i + 1])}
              />
            ))}
            {!column.length && (
              <p className="okr-column-empty">{tr("empty_column")}</p>
            )}
          </section>
        );
      })}
    </div>
  );
}
