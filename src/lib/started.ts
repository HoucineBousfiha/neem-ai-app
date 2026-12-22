import { useSyncExternalStore } from "react";

import { readPreferences, writePreferences } from "@/lib/preferences";

// Whether this install has left the first launch's welcome (language picked, "Start exploring"):
// from then on every launch opens on the marketplace, signed in or not (PLAN.md 7.2).

const listeners = new Set<() => void>();
let started = readPreferences().started === true;

export function markStarted() {
  if (started) return;
  started = true;
  writePreferences({ started: true });
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useStarted = () => useSyncExternalStore(subscribe, () => started);
