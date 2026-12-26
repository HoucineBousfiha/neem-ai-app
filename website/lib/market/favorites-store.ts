"use client";

import type { ListingCard } from "@neem/lib/server/marketplace/catalog";
import { useMemo, useSyncExternalStore } from "react";

import { accountFetch, isRefused, refreshResources, useResource } from "./resource";

// Favorites belong to the account (PLAN.md 7.2), the same list as the app's. A heart changes at once
// and is saved behind; a save that fails puts it back.

export type Favorites = { slugs: string[]; cards: ListingCard[] };

/** Hearts pressed here whose save hasn't come back: they win over the list. A new map on every change. */
let pressed: ReadonlyMap<string, boolean> = new Map();
const NONE: ReadonlyMap<string, boolean> = new Map();
const listeners = new Set<() => void>();
const press = (slug: string, on: boolean | null) => {
  const next = new Map(pressed);
  if (on === null) next.delete(slug);
  else next.set(slug, on);
  pressed = next;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function useFavorites(city: string) {
  const list = useResource<Favorites>(`favorites?city=${encodeURIComponent(city)}`);
  const changes = useSyncExternalStore(subscribe, () => pressed, () => NONE);
  const saved = list.data?.slugs;
  const slugs = useMemo(() => {
    const all = new Set(saved);
    for (const [slug, on] of changes) if (on) all.add(slug);
    else all.delete(slug);
    return all as ReadonlySet<string>;
  }, [saved, changes]);
  return { list, slugs };
}

/** Saves or removes one, shown at once. False when it didn't go through (the heart is back as it was). */
export async function saveFavorite(slug: string, on: boolean): Promise<boolean> {
  press(slug, on);
  for (const delay of [0, 1500]) {
    await new Promise((resolve) => setTimeout(resolve, delay));
    // A later press on the same heart took over.
    if (pressed.get(slug) !== on) return true;
    try {
      await accountFetch(`favorites/${encodeURIComponent(slug)}`, { method: on ? "PUT" : "DELETE" });
      await refreshResources("favorites");
      if (pressed.get(slug) === on) press(slug, null);
      return true;
    } catch (err) {
      if (isRefused(err)) break;
    }
  }
  if (pressed.get(slug) !== on) return true;
  press(slug, null);
  return false;
}
