import { useSyncExternalStore } from "react";

import { keepExplore } from "@/lib/marketplace/explore";

// The search page (src/components/market/search-overlay.tsx) opens over every screen from whatever
// was tapped: a search field, or a page's search button.

/** What was tapped, in window points (measureInWindow), and whether it was a microphone. */
export type SearchFrom = { x: number; y: number; width: number; height: number; voice?: boolean };

let from: SearchFrom | null = null;
const listeners = new Set<() => void>();
function set(next: SearchFrom | null) {
  from = next;
  listeners.forEach((listener) => listener());
}

/** Opens search from what was tapped. `keepWords`: goes on from the words already searched (Categories). */
export function openSearch(start: SearchFrom, { keepWords = false }: { keepWords?: boolean } = {}) {
  if (from) return;
  keepExplore(keepWords);
  set(start);
}
export const closeSearch = () => set(null);

export function useSearchFrom(): SearchFrom | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => from,
  );
}
