import { useEffect, useRef } from "react";
import { Icon } from "../../../shared/ui/Icon";
import { clock, dayLabel, today, tr } from "../i18n";
import type { Occurrence } from "../types";

const minute = (value: string) =>
  Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
function layout(items: Occurrence[]) {
  const sorted = items
    .map((item) => ({
      item,
      start: minute(item.start_time),
      end: Math.max(minute(item.end_time), minute(item.start_time) + 44),
      lane: 0,
      lanes: 1,
    }))
    .sort((a, b) => a.start - b.start || b.end - a.end);
  let group: typeof sorted = [],
    end = -1;
  function flush() {
    const count = Math.max(1, ...group.map((e) => e.lane + 1));
    group.forEach((e) => (e.lanes = count));
    group = [];
  }
  for (const event of sorted) {
    if (event.start >= end) {
      flush();
      end = -1;
    }
    const used = new Set(
      group.filter((e) => e.end > event.start).map((e) => e.lane),
    );
    while (used.has(event.lane)) event.lane++;
    group.push(event);
    end = Math.max(end, event.end);
  }
  flush();
  return sorted;
}
export function TimeGrid({
  days,
  items,
  onAdd,
  onOpen,
  onDay,
}: {
  days: string[];
  items: Occurrence[];
  onAdd: (day: string, hour: number) => void;
  onOpen: (o: Occurrence) => void;
  onDay: (day: string) => void;
}) {
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 7 * 64;
  }, []);
  return (
    <div
      ref={scroll}
      className="agenda-grid-scroll"
      tabIndex={0}
      role="region"
      aria-label={tr("app")}
    >
      <div
        className="agenda-time-grid"
        style={{
          gridTemplateColumns: `48px ${days.map((day) => `minmax(${Math.max(110, ...layout(items.filter((o) => o.date === day)).map((e) => e.lanes * 50))}px, 1fr)`).join(" ")}`,
        }}
      >
        <div className="agenda-grid-corner" aria-hidden="true">
          <Icon name="clock" size={16} />
        </div>
        {days.map((day) => (
          <button
            key={day}
            className={`agenda-day-heading ${day === today() ? "is-today" : ""}`}
            onClick={() => onDay(day)}
          >
            {dayLabel(day, true)}
          </button>
        ))}
        <div className="agenda-time-labels" aria-hidden="true">
          {Array.from({ length: 24 }, (_, hour) => (
            <div key={hour}>{String(hour).padStart(2, "0")}:00</div>
          ))}
        </div>
        {days.map((day) => {
          const entries = items.filter((o) => o.date === day);
          return (
            <div
              key={day}
              className={`agenda-day-column ${day === today() ? "is-today" : ""}`}
            >
              {Array.from({ length: 24 }, (_, hour) => (
                <button
                  key={hour}
                  className="agenda-free-slot"
                  aria-label={tr("free_slot", {
                    day: dayLabel(day),
                    time: `${String(hour).padStart(2, "0")}:00`,
                  })}
                  onClick={() => onAdd(day, hour)}
                />
              ))}
              {layout(entries).map(({ item, start, end, lane, lanes }) => (
                <button
                  key={`${item.series.id}:${item.key}`}
                  className={`agenda-event ${item.kind}`}
                  style={{
                    top: (start / 60) * 64,
                    height: ((end - start) / 60) * 64,
                    left: `calc(${(lane / lanes) * 100}% + 3px)`,
                    width: `calc(${100 / lanes}% - 6px)`,
                  }}
                  onClick={() => onOpen(item)}
                  aria-label={`${tr(item.kind)} : ${item.title}, ${dayLabel(day)}, ${clock(item.start_time)}–${clock(item.end_time)}`}
                >
                  <span className="agenda-event-time">
                    <Icon
                      name={item.kind === "work" ? "check" : "calendar"}
                      size={13}
                    />
                    {clock(item.start_time)} – {clock(item.end_time)}
                  </span>
                  <strong>{item.title}</strong>
                  {end - start >= 90 &&
                    item.assignments.slice(0, 2).map((a) => (
                      <span className="agenda-event-task" key={a.task_id}>
                        {a.resource?.completed ? "✓ " : "· "}
                        {a.resource?.title ?? tr("missing")}
                      </span>
                    ))}
                  {end - start >= 60 && item.assignments.length > 0 && (
                    <small>
                      {tr("tasks_count", { count: item.assignments.length })}
                    </small>
                  )}
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
