"use client";

import type { Follows } from "@neem/lib/server/marketplace/follows";
import { useSyncExternalStore } from "react";

import { accountFetch, isRefused, refreshResources, useResource } from "./resource";

// The shops an account follows (PLAN.md 7.6), the same list as the app's. The button changes at once
// and is saved behind; a save that fails puts it back.

/** Changes whose save hasn't come back: they win over the list. A new map on every change. */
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

/** `has` is null until the list is read. */
export function useFollows(city: string) {
  const list = useResource<Follows>(`follows?city=${encodeURIComponent(city)}`);
  const changes = useSyncExternalStore(subscribe, () => pressed, () => NONE);
  const has = (slug: string) => changes.get(slug) ?? list.data?.slugs.includes(slug) ?? null;
  return { list, has };
}

/** Follows a shop or stops, shown at once. False when it didn't go through (the button is back as it was). */
export async function saveFollow(slug: string, on: boolean): Promise<boolean> {
  press(slug, on);
  for (const delay of [0, 1500]) {
    await new Promise((resolve) => setTimeout(resolve, delay));
    // A later press took over.
    if (pressed.get(slug) !== on) return true;
    try {
      await accountFetch(`follows/${encodeURIComponent(slug)}`, { method: on ? "PUT" : "DELETE" });
      await refreshResources("follows");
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
