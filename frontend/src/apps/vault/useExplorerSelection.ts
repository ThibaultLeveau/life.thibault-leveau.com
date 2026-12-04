import { useEffect, useRef, useState, type RefObject } from "react";

type Box = { left: number; top: number; width: number; height: number };

// Blank-space selection leaves row dragging, controls and touch menus intact.
export function useExplorerSelection(
  surface: RefObject<HTMLDivElement | null>,
  disabled: boolean,
  selected: Set<string>,
  onSelect: (ids: Set<string>) => void,
) {
  const [box, setBox] = useState<Box | null>(null);
  const suppressClick = useRef(false);
  const latest = useRef({ selected, onSelect });
  latest.current = { selected, onSelect };
  useEffect(() => {
    const root = surface.current;
    if (!root || disabled) return;
    let gesture: {
      id: number;
      x: number;
      y: number;
      endX: number;
      endY: number;
      active: boolean;
      base: Set<string>;
      previous: Set<string>;
    } | null = null;
    let frame = 0;
    function stop(cancel = false) {
      cancelAnimationFrame(frame);
      const previous = gesture;
      gesture = null;
      if (previous?.active) {
        suppressClick.current = true;
        if (cancel) latest.current.onSelect(previous.previous);
      }
      if (previous && root?.hasPointerCapture(previous.id))
        root.releasePointerCapture(previous.id);
      setBox(null);
    }
    function update() {
      const g = gesture;
      if (!g?.active) return;
      const left = Math.min(g.x - window.scrollX, g.endX);
      const top = Math.min(g.y - window.scrollY, g.endY);
      const right = Math.max(g.x - window.scrollX, g.endX);
      const bottom = Math.max(g.y - window.scrollY, g.endY);
      setBox({
        left: Math.max(0, left),
        top: Math.max(0, top),
        width: Math.max(0, Math.min(innerWidth, right) - Math.max(0, left)),
        height: Math.max(0, Math.min(innerHeight, bottom) - Math.max(0, top)),
      });
      const ids = new Set(g.base);
      for (const entry of root!.querySelectorAll<HTMLElement>(
        "[data-selection-id]",
      )) {
        const rect = entry.getBoundingClientRect();
        if (
          rect.width &&
          rect.height &&
          rect.left < right &&
          rect.right > left &&
          rect.top < bottom &&
          rect.bottom > top
        )
          ids.add(entry.dataset.selectionId!);
      }
      if (
        ids.size !== latest.current.selected.size ||
        [...ids].some((id) => !latest.current.selected.has(id))
      )
        latest.current.onSelect(ids);
    }
    function draw() {
      const g = gesture;
      if (!g?.active) return;
      const speed =
        g.endY < 48
          ? -Math.min(18, (48 - g.endY) / 3)
          : g.endY > innerHeight - 48
            ? Math.min(18, (g.endY - innerHeight + 48) / 3)
            : 0;
      if (speed) window.scrollBy(0, speed);
      update();
      frame = requestAnimationFrame(draw);
    }
    function down(event: PointerEvent) {
      suppressClick.current = false;
      if (gesture) {
        stop(true);
        return;
      }
      if (
        event.pointerType !== "mouse" ||
        !event.isPrimary ||
        event.button !== 0
      )
        return;
      const target = event.target as HTMLElement;
      const bounds = root!.getBoundingClientRect();
      if (
        !root!.contains(target) &&
        (!target.contains(root) ||
          event.clientY < bounds.top ||
          event.clientY > bounds.bottom)
      )
        return;
      if (
        target.closest(
          "[data-selection-id], button, a, input, label, select, textarea, dialog, [data-selection-toolbar]",
        )
      )
        return;
      gesture = {
        id: event.pointerId,
        x: event.pageX,
        y: event.pageY,
        endX: event.clientX,
        endY: event.clientY,
        active: false,
        base:
          event.ctrlKey || event.metaKey || event.shiftKey
            ? new Set(latest.current.selected)
            : new Set(),
        previous: new Set(latest.current.selected),
      };
    }
    function move(event: PointerEvent) {
      const g = gesture;
      if (!g || g.id !== event.pointerId) return;
      g.endX = Math.max(0, Math.min(innerWidth, event.clientX));
      g.endY = Math.max(0, Math.min(innerHeight, event.clientY));
      if (!g.active && Math.hypot(event.pageX - g.x, event.pageY - g.y) >= 6) {
        g.active = true;
        root!.setPointerCapture(g.id);
        window.getSelection()?.removeAllRanges();
        frame = requestAnimationFrame(draw);
      }
      if (g.active) event.preventDefault();
    }
    function up(event: PointerEvent) {
      if (gesture?.id !== event.pointerId) return;
      if (event.type === "pointerup") update();
      stop(event.type === "pointercancel");
    }
    function key(event: KeyboardEvent) {
      if (event.key !== "Escape" || document.querySelector("dialog[open]"))
        return;
      if (gesture) {
        event.preventDefault();
        stop(true);
      } else if (
        !(event.target as HTMLElement).closest(
          'input:not([type="checkbox"]), textarea, select, [contenteditable=true]',
        )
      )
        latest.current.onSelect(new Set());
    }
    const cancel = () => stop(true);
    const preventText = (event: Event) => {
      if (gesture?.active) event.preventDefault();
    };
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("keydown", key);
    window.addEventListener("blur", cancel);
    window.addEventListener("resize", cancel);
    root.addEventListener("lostpointercapture", cancel);
    root.addEventListener("selectstart", preventText);
    return () => {
      stop();
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("keydown", key);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("resize", cancel);
      root.removeEventListener("lostpointercapture", cancel);
      root.removeEventListener("selectstart", preventText);
    };
  }, [surface, disabled]);
  return { box, suppressClick };
}
