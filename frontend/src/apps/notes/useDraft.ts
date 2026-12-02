import { useCallback, useEffect, useRef, useState } from "react";
import { notesApi } from "./api";
import { fieldsOf, type NotePage, type PageFields } from "./types";

/** One write at a time; a response never replaces text entered while saving. */
export function useDraft(
  initial: NotePage,
  onSaved: (page: NotePage) => void,
  onDirty: (value: boolean) => void,
  onBusy: (value: boolean) => void,
) {
  const [draft, setDraft] = useState<PageFields>(() => fieldsOf(initial));
  const [status, setStatus] = useState<"saved" | "dirty" | "saving" | "error">(
    "saved",
  );
  const [error, setError] = useState("");
  const base = useRef(initial),
    current = useRef(draft),
    alive = useRef(true);
  const dirty = useRef(false),
    pending = useRef<Promise<NotePage | null> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callbacks = useRef({ onSaved, onDirty, onBusy });
  callbacks.current = { onSaved, onDirty, onBusy };
  const saveRef = useRef<() => Promise<NotePage | null>>(async () => null);
  const schedule = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void saveRef.current(), 900);
  };
  const change = useCallback((patch: Partial<PageFields>) => {
    current.current = { ...current.current, ...patch };
    setDraft(current.current);
    dirty.current =
      JSON.stringify(current.current) !==
      JSON.stringify(fieldsOf(base.current));
    callbacks.current.onDirty(dirty.current);
    setError("");
    setStatus(pending.current ? "saving" : dirty.current ? "dirty" : "saved");
    schedule();
  }, []);
  const flush = useCallback(async (): Promise<NotePage | null> => {
    if (timer.current) clearTimeout(timer.current);
    if (pending.current) {
      const previous = await pending.current;
      if (!previous || !alive.current) return null;
      if (dirty.current) return saveRef.current();
      return previous;
    }
    if (!dirty.current) return base.current;
    const sent = structuredClone(current.current);
    setStatus("saving");
    setError("");
    callbacks.current.onBusy(true);
    const operation = notesApi
      .save(base.current.id, base.current.version, sent)
      .then((page) => {
        if (!alive.current) return null;
        base.current = page;
        if (JSON.stringify(sent) === JSON.stringify(current.current)) {
          current.current = fieldsOf(page);
          setDraft(current.current);
          dirty.current = false;
        } else
          dirty.current =
            JSON.stringify(current.current) !== JSON.stringify(fieldsOf(page));
        callbacks.current.onDirty(dirty.current);
        callbacks.current.onSaved(page);
        setStatus(dirty.current ? "dirty" : "saved");
        return page;
      })
      .catch((cause: Error) => {
        if (alive.current && cause.name !== "AbortError") {
          setError(cause.message);
          setStatus("error");
        }
        return null;
      })
      .finally(() => {
        pending.current = null;
        if (alive.current) callbacks.current.onBusy(false);
      });
    pending.current = operation;
    const page = await operation;
    if (page && dirty.current && alive.current) return saveRef.current();
    return page;
  }, []);
  saveRef.current = flush;
  const reset = useCallback((page: NotePage) => {
    if (timer.current) clearTimeout(timer.current);
    base.current = page;
    current.current = fieldsOf(page);
    dirty.current = false;
    setDraft(current.current);
    setError("");
    setStatus("saved");
    callbacks.current.onDirty(false);
    callbacks.current.onSaved(page);
  }, []);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (timer.current) clearTimeout(timer.current);
      callbacks.current.onDirty(false);
      callbacks.current.onBusy(false);
    };
  }, []);
  return { draft, status, error, change, flush, reset, base };
}
