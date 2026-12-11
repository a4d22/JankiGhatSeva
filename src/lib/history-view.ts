"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const TAG = "jgs-view";

/**
 * A screen or tab that remembers where it is in the browser history.
 * Each change pushes a history entry, so the device Back button (and the browser back) moves to the
 * previous screen inside the app instead of closing it. Back from the first screen leaves the page as usual.
 */
export function useHistoryView<T extends string>(initial: T, allowed: readonly T[]) {
  const [value, setValue] = useState<T>(initial);
  const valueRef = useRef<T>(initial);

  // Mark the entry the page was opened on, so Back from it is the normal "leave the page".
  useEffect(() => {
    window.history.replaceState({ ...(window.history.state ?? {}), [TAG]: initial }, "");
  }, [initial]);

  useEffect(() => {
    function onPop(e: PopStateEvent) {
      const stored = (e.state as Record<string, unknown> | null)?.[TAG];
      const next = typeof stored === "string" && (allowed as readonly string[]).includes(stored) ? (stored as T) : initial;
      valueRef.current = next;
      setValue(next);
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [allowed, initial]);

  const go = useCallback((next: T) => {
    if (valueRef.current === next) return;
    window.history.pushState({ ...(window.history.state ?? {}), [TAG]: next }, "");
    valueRef.current = next;
    setValue(next);
  }, []);

  return [value, go] as const;
}
