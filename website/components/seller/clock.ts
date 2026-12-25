"use client";

import { useSyncExternalStore } from "react";

// The time, to the minute, for "Confirm within 5 h": read from a store so components stay pure (no
// Date.now during render); null on the server and before hydration.

const MINUTE = 60_000;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  timer ??= setInterval(() => listeners.forEach((l) => l()), MINUTE);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

const minute = () => Math.floor(Date.now() / MINUTE) * MINUTE;

/** Now, in ms, rounded to the minute; null until the page runs in the browser. */
export function useNow(): number | null {
  return useSyncExternalStore(subscribe, minute, () => null);
}
