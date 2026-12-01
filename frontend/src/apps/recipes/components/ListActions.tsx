import { useRef, type ReactNode } from "react";
import { Icon } from "../../../shared/ui/Icon";
import { tr } from "../i18n";

/** A native disclosure keeps secondary commands reachable by touch and keyboard. */
export function ListActions({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  function close(focus = false) {
    if (!ref.current) return;
    ref.current.open = false;
    if (focus) ref.current.querySelector("summary")?.focus();
  }
  return (
    <details
      className="recipes-list-actions"
      ref={ref}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          close(true);
        }
      }}
    >
      <summary aria-label={tr("list_actions")}>
        <Icon name="more" />
        <span>{tr("list_actions")}</span>
      </summary>
      <div
        onClick={(event) => {
          if ((event.target as HTMLElement).closest("button")) close(true);
        }}
      >
        {children}
      </div>
    </details>
  );
}
