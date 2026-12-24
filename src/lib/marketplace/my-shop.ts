import { useAuth } from "@clerk/expo";
import * as Sentry from "@sentry/react-native";
import { useCallback, useEffect, useSyncExternalStore } from "react";

import { ApiError, useApi } from "@/lib/api";
import type { MyShop } from "@/lib/server/marketplace/my-shop";
import type { MyShopResponse } from "@/lib/server/routes/my-shop";
import { type CleanShopForm, type MarketLocale, statusAfterSave } from "@/shared/marketplace";
import i18n from "@/i18n";
import { alerts } from "@/lib/alerts";

export type { MyShop };

// The signed-in account's shop ("Open your shop" / "My shop", PLAN.md 7.2), read once per account and
// shared by Profile and the shop screens. Sending the form is one tap (rule 6): My shop shows the
// shop at once as it will be, and the save runs in the background, tried again once if no answer came.
type Store = {
  userId: string | null;
  shop: { status: "loading" } | { status: "ready"; shop: MyShop | null } | { status: "error" };
  sending: { status: "idle" } | { status: "sending" } | { status: "failed"; offline: boolean };
};

let store: Store = { userId: null, shop: { status: "loading" }, sending: { status: "idle" } };
let lastSend: (() => void) | null = null;
const listeners = new Set<() => void>();
const set = (next: Partial<Store>) => {
  store = { ...store, ...next };
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

let inflight: Promise<void> | null = null;

async function load(api: ReturnType<typeof useApi>, userId: string) {
  inflight ??= (async () => {
    try {
      const { shop } = (await (await api("/api/my-shop")).json()) as MyShopResponse;
      // A send that started meanwhile knows better than this read.
      if (store.userId === userId && store.sending.status !== "sending") set({ shop: { status: "ready", shop } });
    } catch {
      if (store.userId === userId && store.shop.status !== "ready") set({ shop: { status: "error" } });
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/** The account's shop, read when the account changes; `reload` reads it again (pull to refresh). */
export function useMyShop() {
  const api = useApi();
  const { userId } = useAuth();
  const state = useSyncExternalStore(subscribe, () => store);

  useEffect(() => {
    if (!userId) {
      if (store.userId !== null) set({ userId: null, shop: { status: "loading" }, sending: { status: "idle" } });
      return;
    }
    if (store.userId !== userId) {
      set({ userId, shop: { status: "loading" }, sending: { status: "idle" } });
      void load(api, userId);
    }
  }, [api, userId]);

  const reload = useCallback(() => (userId ? load(api, userId) : Promise.resolve()), [api, userId]);
  const signedIn = !!userId && state.userId === userId;
  return { shop: signedIn ? state.shop : ({ status: "loading" } as const), sending: state.sending, reload };
}

/**
 * Sends the shop form: the shop shows at once as it will be (a new or rejected shop as pending), and
 * the save runs in the background. A refusal won't change on a retry; a lost answer is tried again.
 */
export function sendShop(api: ReturnType<typeof useApi>, form: CleanShopForm, locale: MarketLocale) {
  const current = store.shop.status === "ready" ? store.shop.shop : null;
  const status = statusAfterSave(current?.status ?? null) ?? "suspended";
  const resubmits = status === "pending" && current?.status !== "pending";
  set({
    shop: {
      status: "ready",
      shop: {
        slug: current?.slug ?? "",
        name: form.name,
        cityId: form.cityId,
        phone: form.phone,
        whatsapp: form.whatsapp,
        instagram: form.instagram,
        bio: { ...(current?.bio ?? {}), [locale]: form.bio || undefined },
        status,
        reviewNote: resubmits ? null : (current?.reviewNote ?? null),
        verified: current?.verified ?? false,
        returnPolicyAccepted: true,
        submittedAt: resubmits || !current ? new Date().toISOString() : current.submittedAt,
        zones: form.zones,
        role: "owner",
      },
    },
    sending: { status: "sending" },
  });

  const userId = store.userId;
  const send = async () => {
    set({ sending: { status: "sending" } });
    for (const delay of [0, 1500]) {
      await new Promise((resolve) => setTimeout(resolve, delay));
      try {
        const response = await api("/api/my-shop", { method: "PUT", json: { ...form, locale } });
        const { shop } = (await response.json()) as MyShopResponse;
        if (store.userId === userId) set({ shop: { status: "ready", shop }, sending: { status: "idle" } });
        return;
      } catch (err) {
        if (err instanceof ApiError || delay > 0) {
          if (!(err instanceof TypeError)) Sentry.captureException(err, { tags: { area: "my-shop" } });
          if (store.userId === userId) set({ sending: { status: "failed", offline: err instanceof TypeError } });
          alerts.error({
            id: "shop-save",
            title: i18n.t("alerts.shopFailed"),
            message: i18n.t(err instanceof TypeError ? "alerts.offlineBody" : "alerts.failedBody"),
            action: { label: i18n.t("alerts.retry"), onPress: retrySendShop },
          });
          return;
        }
      }
    }
  };
  lastSend = () => void send();
  void send();
}

/** Tries the last send again (the same form: saving it twice changes nothing). */
export function retrySendShop() {
  lastSend?.();
}
