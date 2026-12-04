import type { DragEvent, ReactNode } from "react";
import { Icon } from "../../../shared/ui/Icon";
import { tr } from "../i18n";
import { useEntryMenu, type MenuPosition } from "./EntryMenu";

export function ExplorerEntry({
  children,
  name,
  className,
  onMenu,
  onDragStart,
  onDragEnd,
  dropProps,
  busy = false,
  selectionId,
}: {
  children: ReactNode;
  name: string;
  className: string;
  onMenu: (position: MenuPosition) => void;
  onDragStart?: (event: DragEvent<HTMLElement>) => void;
  onDragEnd?: () => void;
  dropProps?: {
    onDragOver: (event: DragEvent<HTMLElement>) => void;
    onDragLeave: (event: DragEvent<HTMLElement>) => void;
    onDrop: (event: DragEvent<HTMLElement>) => void;
    "data-drop-target": boolean;
  };
  busy?: boolean;
  selectionId?: string;
}) {
  const interactions = useEntryMenu((position) => {
    if (!busy) onMenu(position);
  });
  return (
    <article
      data-selection-id={selectionId}
      className={className}
      {...interactions}
      draggable={!!onDragStart && !busy}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      {...dropProps}
    >
      {children}
      <button
        className="icon-button vault-entry-actions"
        aria-label={tr("actions_for", { name })}
        aria-haspopup="menu"
        disabled={busy}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          onMenu({
            x: rect.right - 240,
            y: rect.bottom,
            source: event.currentTarget,
          });
        }}
      >
        <Icon name="more" />
      </button>
    </article>
  );
}
