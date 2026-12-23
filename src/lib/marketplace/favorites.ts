import * as Sentry from "@sentry/react-native";
import { useCallback, useEffect, useSyncExternalStore } from "react";

import { useApi } from "@/lib/api";
import { selectionHaptic } from "@/lib/haptics";
import { readPreferences, writePreferences } from "@/lib/preferences";
import { useRequireAccount } from "@/lib/require-account";
import type { FavoritesResponse } from "@/lib/server/routes/favorites";

import { useCatalog } from "./catalog";
import { clearRecent } from "./recent";

// Favorites (PLAN.md 7.2) belong to the account: a guest's heart opens sign-in first. A heart
// changes at once (rule 6) and the change is saved in the background; the account's list is read
// at sign-in and kept on the device, so the hearts show at once on the next launch.

type Stored = { owner: string | null; slugs: ReadonlySet<string> };

const initial = readPreferences().favorites;
// A new object on every change, so memoized renders see it change.
let stored: Stored = { owner: initial?.owner ?? null, slugs: new Set(initial?.slugs ?? []) };
const listeners = new Set<() => void>();
// Hearts changed while the account's list was being read: they win over what it says.
const pending = new Map<string, boolean>();

function set(next: Stored) {
  stored = next;
  writePreferences({ favorites: next.owner ? { owner: next.owner, slugs: [...next.slugs] } : undefined });
  listeners.forEach((listener) => listener());
}

const withChange = (slugs: ReadonlySet<string>, slug: string, on: boolean) => {
  const next = new Set(slugs);
  if (on) next.add(slug);
  else next.delete(slug);
  return next;
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The favorite products' slugs (empty for a guest). */
export function useFavorites(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, () => stored.slugs);
}

/** Mounted once at the root: reads the account's favorites when it's ready, forgets them on sign-out. */
export function useFavoritesSync(userId: string | null, signedOut: boolean) {
  const api = useApi();

  useEffect(() => {
    if (signedOut && stored.owner !== null) {
      set({ owner: null, slugs: new Set() });
      // What the account viewed stays with it too.
      clearRecent();
    }
  }, [signedOut]);

  useEffect(() => {
    if (!userId) return;
    // Another account's hearts never show for this one, even for a moment.
    if (stored.owner !== userId) set({ owner: userId, slugs: new Set() });
    let cancelled = false;
    api("/api/favorites")
      .then(async (response) => {
        const { slugs } = (await response.json()) as FavoritesResponse;
        if (cancelled) return;
        let next: ReadonlySet<string> = new Set(slugs);
        for (const [slug, on] of pending) next = withChange(next, slug, on);
        set({ owner: userId, slugs: next });
      })
      .catch(() => {
        // Offline: the kept hearts still show, and the next launch reads the list again.
      });
    return () => {
      cancelled = true;
    };
  }, [userId, api]);
}

/**
 * The heart's action: opens sign-in for a guest (then adds the favorite), or flips it at once and
 * saves it in the background, tried twice. A save that still fails puts the heart back.
 */
export function useToggleFavorite() {
  const api = useApi();
  const requireAccount = useRequireAccount();

  return useCallback(
    (slug: string) =>
      requireAccount(() => {
        const on = !stored.slugs.has(slug);
        selectionHaptic();
        pending.set(slug, on);
        set({ ...stored, slugs: withChange(stored.slugs, slug, on) });
        void (async () => {
          for (const delay of [0, 1500]) {
            await new Promise((resolve) => setTimeout(resolve, delay));
            // A later tap on the same heart took over.
            if (pending.get(slug) !== on) return;
            try {
              await api(`/api/favorites/${encodeURIComponent(slug)}`, { method: on ? "PUT" : "DELETE" });
              if (pending.get(slug) === on) pending.delete(slug);
              return;
            } catch (err) {
              const status = (err as { status?: number }).status;
              if (status !== undefined && status < 500) break;
              if (delay === 0) continue;
              Sentry.captureException(err, { tags: { area: "favorites" } });
            }
          }
          if (pending.get(slug) !== on) return;
          pending.delete(slug);
          set({ ...stored, slugs: withChange(stored.slugs, slug, !on) });
        })();
      }),
    [api, requireAccount],
  );
}

/** The favorites that can be bought in the city, newest first (the Favorites screen). */
export const useFavoriteCards = (city: string, signedIn: boolean) =>
  useCatalog<FavoritesResponse>(signedIn ? `/api/favorites?city=${encodeURIComponent(city)}` : null);
