import { useEffect, useLayoutEffect, useRef, type HTMLAttributes } from "react";
import { Icon, type IconName } from "../../../shared/ui/Icon";
import { tr } from "../i18n";
export interface MenuPosition {
  x: number;
  y: number;
  source: HTMLElement;
  longPress?: boolean;
}
export interface EntryAction {
  label: string;
  icon: IconName;
  run?: () => void;
  href?: string;
  danger?: boolean;
}

export function useEntryMenu(
  open: (position: MenuPosition) => void,
): HTMLAttributes<HTMLElement> {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const start = useRef({ x: 0, y: 0 });
  const suppress = useRef(false);
  const cancel = () => {
    clearTimeout(timer.current);
  };
  useEffect(() => {
    window.addEventListener("scroll", cancel, true);
    return () => {
      cancel();
      window.removeEventListener("scroll", cancel, true);
    };
  }, []);
  const position = (element: HTMLElement, x: number, y: number) => ({
    x,
    y,
    source: element.querySelector<HTMLElement>(".vault-entry-open") ?? element,
  });
  return {
    onContextMenu: (event) => {
      if ((event.target as HTMLElement).closest("input")) return;
      event.preventDefault();
      cancel();
      open({
        ...position(event.currentTarget, event.clientX, event.clientY),
        longPress:
          event.nativeEvent instanceof PointerEvent &&
          event.nativeEvent.pointerType === "touch",
      });
    },
    onKeyDown: (event) => {
      if (
        event.key === "ContextMenu" ||
        (event.shiftKey && event.key === "F10")
      ) {
        event.preventDefault();
        const rect = event.currentTarget.getBoundingClientRect();
        open(position(event.currentTarget, rect.left + 24, rect.top + 24));
      }
    },
    onPointerDown: (event) => {
      cancel();
      // A new gesture is intentional, even immediately after closing the menu.
      suppress.current = false;
      if (
        event.pointerType === "mouse" ||
        !event.isPrimary ||
        (event.target as HTMLElement).closest("input, .vault-entry-actions")
      )
        return;
      start.current = { x: event.clientX, y: event.clientY };
      const element = event.currentTarget;
      timer.current = setTimeout(() => {
        suppress.current = true;
        open({
          ...position(element, start.current.x, start.current.y),
          longPress: true,
        });
      }, 550);
    },
    onPointerMove: (event) => {
      if (
        Math.hypot(
          event.clientX - start.current.x,
          event.clientY - start.current.y,
        ) > 10
      )
        cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onClickCapture: (event) => {
      if (suppress.current && event.detail > 0) {
        suppress.current = false;
        event.preventDefault();
        event.stopPropagation();
      }
    },
  };
}

export function EntryMenu({
  title,
  position,
  actions,
  onClose,
}: {
  title: string;
  position: MenuPosition;
  actions: EntryAction[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // The initiating finger may be released over an action after the sheet opens.
  // A fresh pointer-down marks an intentional tap, even on browsers without a ghost click.
  const suppressRelease = useRef(!!position.longPress);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    const place = () => {
      dialog.style.left = "";
      dialog.style.top = "";
      if (window.matchMedia("(min-width: 801px)").matches) {
        const rect = dialog.getBoundingClientRect();
        dialog.style.left = `${Math.max(8, Math.min(position.x, innerWidth - rect.width - 8))}px`;
        dialog.style.top = `${Math.max(8, Math.min(position.y, innerHeight - rect.height - 8))}px`;
      }
    };
    place();
    window.addEventListener("resize", place);
    dialog.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    return () => {
      window.removeEventListener("resize", place);
      dialog.close();
      if (
        position.source.isConnected &&
        position.source.getClientRects().length
      )
        position.source.focus({ preventScroll: true });
      else
        document
          .querySelector<HTMLElement>("#vault-main")
          ?.focus({ preventScroll: true });
    };
  }, [position]);
  return (
    <dialog
      ref={ref}
      className="vault-context-menu"
      aria-label={tr("actions_for", { name: title })}
      onPointerDownCapture={() => {
        suppressRelease.current = false;
      }}
      onClickCapture={(event) => {
        if (suppressRelease.current && event.detail > 0) {
          suppressRelease.current = false;
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="vault-menu-heading">
        <strong>{title}</strong>
        <button
          className="icon-button"
          aria-label={tr("close")}
          onClick={onClose}
        >
          <Icon name="x" />
        </button>
      </div>
      <div
        role="menu"
        aria-label={tr("actions_for", { name: title })}
        onKeyDown={(event) => {
          if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key))
            return;
          event.preventDefault();
          const items = Array.from(
            event.currentTarget.querySelectorAll<HTMLElement>(
              '[role="menuitem"]',
            ),
          );
          const index = items.indexOf(document.activeElement as HTMLElement);
          items[
            event.key === "Home"
              ? 0
              : event.key === "End"
                ? items.length - 1
                : (index + (event.key === "ArrowDown" ? 1 : items.length - 1)) %
                  items.length
          ]?.focus();
        }}
      >
        {actions.map((action) =>
          action.href ? (
            <a
              key={action.label}
              role="menuitem"
              href={action.href}
              download
              onClick={onClose}
            >
              <Icon name={action.icon} />
              {action.label}
            </a>
          ) : (
            <button
              key={action.label}
              type="button"
              role="menuitem"
              className={action.danger ? "is-danger" : ""}
              onClick={() => {
                onClose();
                action.run?.();
              }}
            >
              <Icon name={action.icon} />
              {action.label}
            </button>
          ),
        )}
      </div>
    </dialog>
  );
}
