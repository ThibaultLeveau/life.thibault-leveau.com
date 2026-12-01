import { useId, useRef, useState } from "react";
import { tr } from "../../shared/i18n";
import { Dialog } from "../../shared/ui/Dialog";
import { Icon } from "../../shared/ui/Icon";
import { ApplicationMark } from "../../shared/ui/ApplicationMark";
import type { Application } from "./types";

function searchable(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function ApplicationPicker({
  items,
  onClose,
}: {
  items: Application[];
  onClose: () => void;
}) {
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const terms = searchable(query).trim().split(/\s+/).filter(Boolean);
  const matches = items.filter((item) => {
    const text = searchable(`${item.name} ${item.description} ${item.id}`);
    return terms.every((term) => text.includes(term));
  });

  return (
    <Dialog title={tr("applications_view_all")} wide onClose={onClose}>
      <div
        className="application-picker"
        onKeyDown={(event) => {
          // Search inputs otherwise consume Escape to clear their native field.
          if (event.key === "Escape" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            event.stopPropagation();
            onClose();
          }
        }}
      >
        <form
          className="application-picker-search"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            if (terms.length)
              results.current?.querySelector<HTMLAnchorElement>("a")?.click();
          }}
        >
          <Icon name="search" size={20} />
          <label htmlFor={`${id}-search`} className="sr-only">
            {tr("applications_search")}
          </label>
          <input
            ref={field}
            id={`${id}-search`}
            type="search"
            autoComplete="off"
            spellCheck={false}
            placeholder={tr("applications_search")}
            value={query}
            aria-controls={`${id}-results`}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) {
                if (event.key === "Enter") event.preventDefault();
                return;
              }
              if (event.key === "ArrowDown") {
                event.preventDefault();
                results.current?.querySelector<HTMLAnchorElement>("a")?.focus();
              }
            }}
          />
          {query && (
            <button
              className="icon-button"
              type="button"
              aria-label={tr("applications_clear_search")}
              onClick={() => {
                setQuery("");
                field.current?.focus();
              }}
            >
              <Icon name="x" size={18} />
            </button>
          )}
        </form>
        <p className="application-picker-count" role="status">
          {tr("application_count", { count: matches.length })}
        </p>
        <div
          className="application-picker-results"
          id={`${id}-results`}
          ref={results}
          onKeyDown={(event) => {
            if (
              event.altKey ||
              event.ctrlKey ||
              event.metaKey ||
              event.nativeEvent.isComposing
            )
              return;
            const links = Array.from(
              results.current?.querySelectorAll<HTMLAnchorElement>("a") ?? [],
            );
            const index = links.indexOf(event.target as HTMLAnchorElement);
            if (index < 0) return;
            const columns =
              links.length > 1 && links[0].offsetTop === links[1].offsetTop
                ? 2
                : 1;
            let next: number;
            if (event.key === "ArrowDown") next = index + columns;
            else if (event.key === "ArrowUp") next = index - columns;
            else if (event.key === "ArrowRight") next = index + 1;
            else if (event.key === "ArrowLeft") next = index - 1;
            else if (event.key === "Home") next = 0;
            else if (event.key === "End") next = links.length - 1;
            else return;
            event.preventDefault();
            if (next < 0) field.current?.focus();
            else links[Math.min(next, links.length - 1)]?.focus();
          }}
        >
          {matches.map((application) => (
            <a
              className="application-picker-result"
              key={application.id}
              href={application.path}
              aria-label={tr("open_application", { name: application.name })}
            >
              <span className="application-shortcut-icon">
                <ApplicationMark icon={application.icon} size={48} />
              </span>
              <span className="application-picker-result-text">
                <strong>{application.name}</strong>
                <span>{application.description}</span>
              </span>
            </a>
          ))}
          {!matches.length && (
            <div className="application-picker-empty">
              <Icon name={items.length ? "search" : "grid"} size={28} />
              <h3>
                {tr(
                  items.length
                    ? "applications_no_results"
                    : "applications_none_enabled",
                )}
              </h3>
              <p>
                {tr(
                  items.length
                    ? "applications_search_hint"
                    : "choose_your_applications_in_the_library",
                )}
              </p>
            </div>
          )}
        </div>
        <footer className="application-picker-footer">
          <span>{tr("applications_picker_hint")}</span>
          <a className="application-collection-library" href="/applications">
            <Icon name="grid" size={16} />
            {tr("open_the_library")}
          </a>
        </footer>
      </div>
    </Dialog>
  );
}
