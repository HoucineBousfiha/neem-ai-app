import * as Sentry from "@sentry/react-native";
import { type Href, router } from "expo-router";
import { useCallback, useSyncExternalStore } from "react";

import i18n from "@/i18n";
import { alerts } from "@/lib/alerts";
import { useApi } from "@/lib/api";
import { selectionHaptic } from "@/lib/haptics";
import { useRequireAccount } from "@/lib/require-account";
import type { FollowsResponse } from "@/lib/server/routes/follows";

import { refreshCatalog, useCatalog } from "./catalog";

// Following a shop (PLAN.md 7.6) belongs to the account, as favorites do: a guest signs in first.
// The button changes at once (rule 6), the change is saved behind and tried twice; one that fails
// puts it back. The shops and what is new in them show in Favorites.

/** Shops tab of Favorites. */
export const followsHref = { pathname: "/favorites", params: { tab: "shops" } } as unknown as Href;

const pathFor = (city: string) => `/api/follows?city=${encodeURIComponent(city)}` as const;

/** Changes whose save hasn't come back: they win over the list. A new map on every change. */
let pressed: ReadonlyMap<string, boolean> = new Map();
const listeners = new Set<() => void>();
function press(slug: string, on: boolean | null) {
  const next = new Map(pressed);
  if (on === null) next.delete(slug);
  else next.set(slug, on);
  pressed = next;
  listeners.forEach((listener) => listener());
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** The shops followed, the button's change included. `has` is null until the list is read. */
export function useFollows(city: string, signedIn: boolean) {
  const { state, refresh } = useCatalog<FollowsResponse>(signedIn ? pathFor(city) : null);
  const changes = useSyncExternalStore(subscribe, () => pressed);
  const slugs = state.status === "ready" ? state.data.slugs : null;
  const has = (slug: string) => changes.get(slug) ?? (signedIn ? (slugs?.includes(slug) ?? null) : false);
  return { state, refresh, has };
}

function setFollow(api: ReturnType<typeof useApi>, shop: { slug: string; name: string }, city: string, on: boolean) {
  const { slug, name } = shop;
  const id = `follow:${slug}`;
  press(slug, on);
  if (on)
    alerts.success({
      id,
      title: i18n.t("alerts.shopFollowed", { shop: name }),
      message: i18n.t("alerts.shopFollowedBody"),
      action: { label: i18n.t("alerts.view"), onPress: () => router.navigate(followsHref) },
      quiet: true,
    });
  else
    alerts.info({
      id,
      title: i18n.t("alerts.shopUnfollowed", { shop: name }),
      action: { label: i18n.t("alerts.undo"), onPress: () => setFollow(api, shop, city, true) },
      quiet: true,
    });
  void (async () => {
    for (const delay of [0, 1500]) {
      await new Promise((resolve) => setTimeout(resolve, delay));
      // A later tap took over.
      if (pressed.get(slug) !== on) return;
      try {
        await api(`/api/follows/${encodeURIComponent(slug)}`, { method: on ? "PUT" : "DELETE" });
        await refreshCatalog(api, [pathFor(city)]);
        if (pressed.get(slug) === on) press(slug, null);
        return;
      } catch (err) {
        const status = (err as { status?: number }).status;
        if (status !== undefined && status < 500) break;
        if (delay > 0 && status !== undefined) Sentry.captureException(err, { tags: { area: "follows" } });
      }
    }
    if (pressed.get(slug) !== on) return;
    press(slug, null);
    alerts.error({ id, title: i18n.t("alerts.followFailed"), message: i18n.t("alerts.offlineBody") });
  })();
}

/** The Follow button's action. */
export function useSetFollow(city: string) {
  const api = useApi();
  const requireAccount = useRequireAccount();
  return useCallback(
    (shop: { slug: string; name: string }, on: boolean) => {
      selectionHaptic();
      requireAccount(() => setFollow(api, shop, city, on));
    },
    [api, city, requireAccount],
  );
}
