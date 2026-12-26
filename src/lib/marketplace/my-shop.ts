import { useAuth } from "@clerk/expo";
import * as Sentry from "@sentry/react-native";
import { useCallback, useEffect, useSyncExternalStore } from "react";

import { ApiError, useApi } from "@/lib/api";
import { aboutMe, aboutShop, useLive } from "@/lib/live";
import type { MyShop } from "@/lib/server/marketplace/my-shop";
import type { MyShopResponse } from "@/lib/server/routes/my-shop";
import type { ProductPhoto } from "@/lib/free-simulation-draft";
import { uploadProductPhoto } from "@/lib/simulation-client";
import { type BusinessDocument, type CleanShopForm, type MarketLocale, statusAfterSave } from "@/shared/marketplace";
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
  // Edited on the website, reviewed by Neem, or joined and left. A read on its way may be from before.
  useLive((change) => {
    if (aboutMe(change, "shop") || aboutShop(change, "shop", "team")) void (inflight ? inflight.then(reload) : reload());
  });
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
        verification: current?.verification ?? { state: "none", note: null, submittedAt: null },
        returnPolicyAccepted: true,
        submittedAt: resubmits || !current ? new Date().toISOString() : current.submittedAt,
        zones: form.zones,
        role: "owner",
        dailyEmail: current?.dailyEmail ?? null,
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

export type VerificationDraft = { document: BusinessDocument; number: string; documentPhoto: ProductPhoto; idPhoto: ProductPhoto };

let lastVerification: (() => void) | null = null;

/**
 * Sends the Verified badge request (rule 6): My shop shows it in review at once, while the two photos
 * upload privately and the request is sent in the background, tried again once. If it fails, the
 * badge card goes back to where it was and an alert offers to try again (the uploads already done
 * are kept).
 */
export function sendVerification(api: ReturnType<typeof useApi>, draft: VerificationDraft) {
  const userId = store.userId;
  const current = store.shop.status === "ready" ? store.shop.shop : null;
  if (!current) return;
  const before = current.verification;
  const setVerification = (verification: MyShop["verification"]) => {
    if (store.userId !== userId || store.shop.status !== "ready" || !store.shop.shop) return;
    set({ shop: { status: "ready", shop: { ...store.shop.shop, verification } } });
  };
  setVerification({ state: "pending", note: null, submittedAt: new Date().toISOString() });

  const uploaded: { document?: string; id?: string } = {};
  const send = async () => {
    setVerification({ state: "pending", note: null, submittedAt: new Date().toISOString() });
    for (const delay of [0, 1500]) {
      await new Promise((resolve) => setTimeout(resolve, delay));
      try {
        uploaded.document ??= await uploadProductPhoto(api, draft.documentPhoto);
        uploaded.id ??= await uploadProductPhoto(api, draft.idPhoto);
        await api("/api/my-shop/verification", {
          method: "POST",
          json: { document: draft.document, number: draft.number, documentFileId: uploaded.document, idFileId: uploaded.id },
        });
        return;
      } catch (err) {
        // A refused upload won't pass on a retry (the server may have taken both already): upload both again.
        if (err instanceof ApiError && (err.code === "invalid_document_photo" || err.code === "invalid_id_photo")) {
          delete uploaded.document;
          delete uploaded.id;
        }
        if (err instanceof ApiError || delay > 0) {
          if (!(err instanceof TypeError)) Sentry.captureException(err, { tags: { area: "verification" } });
          setVerification(before);
          alerts.error({
            id: "verification",
            title: i18n.t("alerts.verificationFailed"),
            message: i18n.t(err instanceof TypeError ? "alerts.offlineBody" : "alerts.failedBody"),
            action: { label: i18n.t("alerts.retry"), onPress: retrySendVerification },
          });
          return;
        }
      }
    }
  };
  lastVerification = () => void send();
  void send();
}

/** Tries the last badge request again. */
export function retrySendVerification() {
  lastVerification?.();
}

let emailSaves: Promise<void> = Promise.resolve();

/** The morning email, on or off (rule 6): the switch moves at once, the saves follow one after the other. */
export function setDailyEmailSoon(api: ReturnType<typeof useApi>, on: boolean) {
  const userId = store.userId;
  const show = (dailyEmail: boolean) => {
    if (store.userId === userId && store.shop.status === "ready" && store.shop.shop) set({ shop: { status: "ready", shop: { ...store.shop.shop, dailyEmail } } });
  };
  show(on);
  emailSaves = emailSaves.then(async () => {
    for (const delay of [0, 1500]) {
      await new Promise((resolve) => setTimeout(resolve, delay));
      try {
        await api("/api/my-shop/daily-email", { method: "PUT", json: { on } });
        return;
      } catch (err) {
        if (!(err instanceof ApiError) && delay === 0) continue;
        if (!(err instanceof TypeError)) Sentry.captureException(err, { tags: { area: "my-shop" } });
        show(!on);
        alerts.error({
          id: "daily-email",
          title: i18n.t("alerts.dailyEmailFailed"),
          message: i18n.t(err instanceof TypeError ? "alerts.offlineBody" : "alerts.failedBody"),
          action: { label: i18n.t("alerts.retry"), onPress: () => setDailyEmailSoon(api, on) },
        });
        return;
      }
    }
  });
}

/**
 * Staff leave the shop: the account runs no shop at once (Profile shows "Open your shop" again) and
 * the leave is sent in the background, tried twice. If it fails, the shop comes back with an alert.
 */
export function leaveShopSoon(api: ReturnType<typeof useApi>) {
  const userId = store.userId;
  if (!userId || store.shop.status !== "ready" || !store.shop.shop) return;
  const before = store.shop;
  set({ shop: { status: "ready", shop: null } });
  alerts.success({ id: "leave-shop", title: i18n.t("alerts.leftShop", { shop: before.shop?.name ?? "" }) });
  void (async () => {
    for (const delay of [0, 1500]) {
      await new Promise((resolve) => setTimeout(resolve, delay));
      try {
        await api(`/api/my-shop/team/members/${userId}`, { method: "DELETE" });
        return;
      } catch (err) {
        if (err instanceof ApiError || delay > 0) {
          if (!(err instanceof TypeError)) Sentry.captureException(err, { tags: { area: "team" } });
          if (store.userId === userId) set({ shop: before });
          alerts.error({ id: "leave-shop", title: i18n.t("alerts.leaveFailed"), message: i18n.t(err instanceof TypeError ? "alerts.offlineBody" : "alerts.failedBody") });
          return;
        }
      }
    }
  })();
}
