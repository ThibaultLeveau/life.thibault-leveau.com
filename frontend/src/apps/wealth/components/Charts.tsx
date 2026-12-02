import { useEffect, useId, useRef, useState } from "react";
import { dateLabel, money, tr } from "../i18n";
import {
  accountCategories,
  type ReportSummary,
  type SnapshotEntry,
} from "../types";
export const categoryColors = {
  cash: "var(--ui-priority-3)",
  savings: "var(--ui-accent)",
  investment: "var(--ui-soon)",
  property: "var(--ui-today)",
  other: "var(--ui-muted)",
};
export function Evolution({
  history,
  selected,
  onSelect,
}: {
  history: ReportSummary[];
  selected: string;
  onSelect: (id: string) => void;
}) {
  const [period, setPeriod] = useState("all");
  const gradient = useId();
  const chart = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(680);
  useEffect(() => {
    const element = chart.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setWidth(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const cutoff = history.length
    ? new Date(history.at(-1)!.as_of + "T12:00:00")
    : new Date();
  cutoff.setMonth(cutoff.getMonth() - (period === "year" ? 12 : 3));
  const data =
    period === "all"
      ? history
      : history.filter((r) => new Date(r.as_of + "T12:00:00") >= cutoff);
  const [min, max] = [
    Math.min(0, ...data.map((r) => r.net_cents)),
    Math.max(1, ...data.map((r) => r.assets_cents)),
  ];
  const height = width < 480 ? 190 : 220,
    left = Math.max(
      62,
      ...[min, (min + max) / 2, max].map(
        (value) => money(value, true).length * 7 + 10,
      ),
    ),
    right = 12,
    top = 18,
    bottom = 30;
  const first = Date.parse(data[0]?.as_of ?? "2000-01-01"),
    last = Date.parse(data.at(-1)?.as_of ?? "2000-01-01");
  const x = (r: ReportSummary) =>
    data.length === 1
      ? (left + width - right) / 2
      : left +
        ((Date.parse(r.as_of) - first) / Math.max(1, last - first)) *
          (width - left - right);
  const y = (v: number) =>
    top + ((max - v) / Math.max(1, max - min)) * (height - top - bottom);
  const path = (key: "net_cents" | "assets_cents") =>
    data.map((r, i) => `${i ? "L" : "M"}${x(r)},${y(r[key])}`).join(" ");
  return (
    <section className="wealth-panel wealth-evolution">
      <header className="wealth-panel-heading">
        <div>
          <h2>{tr("evolution")}</h2>
          <p>{tr("evolution_hint")}</p>
        </div>
        <label>
          <span className="sr-only">{tr("period")}</span>
          <select
            aria-label={tr("period")}
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          >
            {(["all", "year", "quarter"] as const).map((p) => (
              <option value={p} key={p}>
                {tr(p)}
              </option>
            ))}
          </select>
        </label>
      </header>
      <div className="wealth-chart-legend">
        <span>
          <i style={{ background: "var(--ui-accent)" }} />
          {tr("net")}
        </span>
        <span>
          <i style={{ background: "var(--ui-priority-3)" }} />
          {tr("assets")}
        </span>
      </div>
      {data.length ? (
        <>
          <svg
            ref={chart}
            className="wealth-line-chart"
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={tr("evolution")}
          >
            <defs>
              <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
                <stop stopColor="var(--ui-accent)" stopOpacity=".18" />
                <stop offset="1" stopColor="var(--ui-accent)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0, 0.5, 1].map((v) => {
              const value = min + (max - min) * v;
              return (
                <g key={v}>
                  <line
                    x1={left}
                    x2={width - right}
                    y1={y(value)}
                    y2={y(value)}
                    stroke="var(--ui-border)"
                    strokeDasharray="3 5"
                  />
                  <text x={left - 10} y={y(value) + 4} textAnchor="end">
                    {money(value, true)}
                  </text>
                </g>
              );
            })}
            {data.length > 1 && (
              <path
                d={`${path("net_cents")} L${x(data.at(-1)!)},${y(min)} L${x(data[0])},${y(min)} Z`}
                fill={`url(#${gradient})`}
              />
            )}
            <path
              d={path("assets_cents")}
              fill="none"
              stroke="var(--ui-priority-3)"
              strokeWidth="2"
              strokeDasharray="6 5"
            />
            <path
              d={path("net_cents")}
              fill="none"
              stroke="var(--ui-accent)"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            {data.map((r) => (
              <g key={r.id}>
                <circle
                  cx={x(r)}
                  cy={y(r.net_cents)}
                  r={r.id === selected ? 6 : 3}
                  fill="var(--ui-accent)"
                  stroke="var(--ui-paper)"
                  strokeWidth="2"
                >
                  <title>
                    {dateLabel(r.as_of)} · {money(r.net_cents)}
                  </title>
                </circle>
              </g>
            ))}
            <text x={width < 480 ? 0 : left} y={height - 4}>
              {dateLabel(data[0].as_of)}
            </text>
            {data.length > 1 && (
              <text x={width - right} y={height - 4} textAnchor="end">
                {dateLabel(data.at(-1)!.as_of)}
              </text>
            )}
          </svg>
          {data.length === 1 && (
            <p className="wealth-caption">{tr("one_point")}</p>
          )}
          <details className="wealth-data-table">
            <summary>{tr("chart_table")}</summary>
            <div
              className="wealth-table-scroll"
              tabIndex={0}
              role="region"
              aria-label={tr("chart_table")}
            >
              <table>
                <thead>
                  <tr>
                    <th>{tr("date")}</th>
                    <th>{tr("assets")}</th>
                    <th>{tr("debts")}</th>
                    <th>{tr("net")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <button
                          className="text-button"
                          aria-pressed={r.id === selected}
                          onClick={() => onSelect(r.id)}
                        >
                          {dateLabel(r.as_of)}
                        </button>
                      </td>
                      <td>{money(r.assets_cents)}</td>
                      <td>{money(r.debts_cents)}</td>
                      <td>{money(r.net_cents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      ) : (
        <p>{tr("no_period")}</p>
      )}
    </section>
  );
}
export function Allocation({ entries }: { entries: SnapshotEntry[] }) {
  const groups = accountCategories
    .map((category) => ({
      category,
      value: entries
        .filter((e) => e.kind === "account" && e.category === category)
        .reduce((sum, e) => sum + Math.max(0, e.balance_cents), 0),
    }))
    .filter((g) => g.value > 0);
  const total = groups.reduce((sum, g) => sum + g.value, 0);
  let offset = 0;
  return (
    <section className="wealth-panel wealth-allocation">
      <header className="wealth-panel-heading">
        <div>
          <h2>{tr("allocation")}</h2>
          <p>{tr("allocation_hint")}</p>
        </div>
      </header>
      {total ? (
        <>
          <div
            className="wealth-allocation-bar"
            role="img"
            aria-label={tr("allocation")}
          >
            {groups.map((g) => (
              <span
                key={g.category}
                style={{
                  flex: g.value,
                  background: categoryColors[g.category],
                }}
              />
            ))}
          </div>
          <div className="wealth-donut">
            <svg viewBox="0 0 200 200" role="img" aria-label={tr("allocation")}>
              <circle
                cx="100"
                cy="100"
                r="76"
                fill="none"
                stroke="var(--ui-border)"
                strokeWidth="22"
              />
              {groups.map((g) => {
                const start = offset;
                offset += (g.value / total) * 100;
                return (
                  <circle
                    key={g.category}
                    cx="100"
                    cy="100"
                    r="76"
                    pathLength="100"
                    fill="none"
                    stroke={categoryColors[g.category]}
                    strokeWidth="22"
                    strokeDasharray={`${Math.max(0.05, (g.value / total) * 100 - 0.8)} 100`}
                    strokeDashoffset={-start}
                    transform="rotate(-90 100 100)"
                  >
                    <title>
                      {tr(g.category)} · {money(g.value)}
                    </title>
                  </circle>
                );
              })}
            </svg>
            <div>
              <span>{tr("assets")}</span>
              <strong>{money(total, true)}</strong>
            </div>
          </div>
          <ul className="wealth-allocation-list">
            {groups.map((g) => (
              <li key={g.category}>
                <i style={{ background: categoryColors[g.category] }} />
                <span>
                  {tr(g.category)}
                  <small>{Math.round((g.value / total) * 100)} %</small>
                </span>
                <strong>{money(g.value)}</strong>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="wealth-empty-chart">{tr("no_assets")}</p>
      )}
    </section>
  );
}
