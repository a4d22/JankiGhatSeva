"use client";

import { useMemo, useSyncExternalStore } from "react";

const REFRESH_MS = 30_000;

// Subscribers are notified every REFRESH_MS; the snapshot is the current 30-second "tick".
function subscribe(onTick: () => void) {
  const id = window.setInterval(onTick, REFRESH_MS);
  return () => window.clearInterval(id);
}

function getTick(): number {
  return Math.floor(Date.now() / REFRESH_MS);
}

/**
 * Current time, refreshed every 30 s so past arrival slots are disabled automatically.
 * Returns null on the server and during hydration, so markup never depends on the machine's clock.
 */
export function useNow(): Date | null {
  const tick = useSyncExternalStore(subscribe, getTick, () => null);
  return useMemo(() => (tick === null ? null : new Date()), [tick]);
}
