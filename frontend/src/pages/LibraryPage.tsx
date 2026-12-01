import { useRef, useState } from "react";
import { tr } from "../shared/i18n";
import { useApplications } from "../platform/applications/ApplicationProvider";
import { ApplicationCard } from "../platform/applications/ApplicationCard";
import { ApplicationMark } from "../shared/ui/ApplicationMark";
import { Icon } from "../shared/ui/Icon";
import { ErrorMessage } from "../shared/ui/Dialog";
import "./library.css";

const searchable = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export function LibraryPage() {
  const { items, busy, actionError, notice, setEnabled } = useApplications();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const search = useRef<HTMLInputElement>(null);
  const filterGroup = useRef<HTMLDivElement>(null);
  const applications = items ?? [];
  const enabled = applications.filter((app) => app.enabled).length;
  const matches = applications.filter(
    (app) =>
      (filter === "all" ||
        (filter === "enabled" ? app.enabled : !app.enabled)) &&
      searchable(`${app.name} ${app.description}`).includes(
        searchable(query.trim()),
      ),
  );
  return (
    <div className="application-store">
      <section className="store-hero" aria-labelledby="library-title">
        <div className="store-hero-copy">
          <p className="store-eyebrow">LifeOS Store</p>
          <h1 id="library-title">
            {tr("store_title")}
            <span>{tr("store_title_tail")}</span>
          </h1>
          <p>{tr("store_intro")}</p>
          <span className="store-signature">
            <Icon name="grid" size={16} />
            {tr("store_signature")}
          </span>
        </div>
        <div className="store-art" aria-hidden="true">
          {applications.slice(0, 7).map((app) => (
            <span key={app.id}>
              <ApplicationMark icon={app.icon} size={72} />
            </span>
          ))}
        </div>
      </section>
      <section
        className="store-catalogue"
        aria-labelledby="store-catalogue-title"
      >
        <div className="store-catalogue-heading">
          <div>
            <h2 id="store-catalogue-title">{tr("store_explore")}</h2>
            <p>
              {tr("store_results", { count: applications.length })} ·{" "}
              {tr("store_enabled_count", { count: enabled })}
            </p>
          </div>
          <div className="store-search">
            <Icon name="search" size={20} />
            <label className="sr-only" htmlFor="store-search">
              {tr("store_search")}
            </label>
            <input
              id="store-search"
              ref={search}
              type="search"
              value={query}
              placeholder={tr("store_search")}
              onChange={(event) => setQuery(event.target.value)}
            />
            {query && (
              <button
                className="icon-button"
                type="button"
                aria-label={tr("store_clear")}
                onClick={() => {
                  setQuery("");
                  search.current?.focus();
                }}
              >
                <Icon name="x" />
              </button>
            )}
          </div>
        </div>
        <div className="store-toolbar">
          <div
            ref={filterGroup}
            className="store-filters"
            role="group"
            aria-label={tr("store_filter")}
          >
            {(["all", "enabled", "discover"] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                {tr(`store_${value}`)}
              </button>
            ))}
          </div>
          <p className="store-results" role="status">
            {tr("store_results", { count: matches.length })}
          </p>
        </div>
        <ErrorMessage message={actionError} />
        <p className="store-notice" role="status">
          {notice}
        </p>
        <div className="application-grid store-grid" aria-busy={busy}>
          {matches.map((application) => (
            <ApplicationCard
              key={application.id}
              application={application}
              library
              busy={busy}
              onToggle={() => {
                // A filtered card may disappear after activation: retain a useful keyboard focus.
                if (filter !== "all")
                  filterGroup.current
                    ?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
                    ?.focus();
                void setEnabled(application.id, !application.enabled);
              }}
            />
          ))}
        </div>
        {!matches.length && (
          <div className="store-empty">
            <Icon name="search" size={28} />
            <h3>{tr("store_empty")}</h3>
            <p>{tr("store_empty_hint")}</p>
            <button
              className="secondary-button"
              type="button"
              onClick={() => {
                setQuery("");
                setFilter("all");
                search.current?.focus();
              }}
            >
              {tr("store_reset")}
            </button>
          </div>
        )}
      </section>
      <p className="store-footnote">
        <Icon name="restore" size={18} />
        {tr("you_can_disable_an_application_at_any_time_your_data")}
      </p>
    </div>
  );
}
