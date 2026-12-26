import { useAuth } from "@clerk/expo";
import * as Sentry from "@sentry/react-native";
import { randomUUID } from "expo-crypto";
import { useMemo, useSyncExternalStore } from "react";

import i18n from "@/i18n";
import { alerts } from "@/lib/alerts";
import { ApiError, type useApi } from "@/lib/api";
import type { ShopPromotionsResponse } from "@/lib/server/routes/my-shop/promotions";
import { type ListingPromotion, type MarketLocale, type Promotion, promotionState } from "@/shared/marketplace";

import { refreshCatalog, useCatalog } from "./catalog";

const PATH = "/api/my-shop/promotions";
type Api = ReturnType<typeof useApi>;

/** One just sent shows at once (rule 6), until the list read again holds it; a failed one waits for Try again. */
export type ShownPromotion = Promotion & { sync?: { status: "sending" } | { status: "failed"; retry: () => void } };

type Store = { sent: readonly (ShownPromotion & { userId: string })[]; stopping: ReadonlySet<string> };
let store: Store = { sent: [], stopping: new Set() };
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

/** The shop's promotions: running, coming, ended. A change made elsewhere shows here too. */
export function useShopPromotions() {
  const { state, refresh } = useCatalog<ShopPromotionsResponse>(PATH);
  const { userId } = useAuth();
  const { sent, stopping } = useSyncExternalStore(subscribe, () => store);
  const data = state.status === "ready" ? state.data : null;
  const promotions = useMemo((): ShownPromotion[] | null => {
    if (!data) return null;
    const read = data.promotions.map((item) => (stopping.has(item.id) && item.state !== "ended" ? { ...item, state: "ended" as const, stopped: true } : item));
    return [...sent.filter((mine) => mine.userId === userId && !read.some((item) => item.id === mine.id)), ...read];
  }, [data, sent, stopping, userId]);
  return { state, today: data?.today ?? null, promotions, refresh };
}

/** Twice when no answer came; a refusal is final. */
async function twice(attempt: () => Promise<unknown>) {
  try {
    await attempt();
  } catch (err) {
    if (err instanceof ApiError) throw err;
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await attempt();
  }
}

const drop = (id: string) => set({ sent: store.sent.filter((item) => item.id !== id) });
const mark = (id: string, sync: ShownPromotion["sync"]) => set({ sent: store.sent.map((item) => (item.id === id ? { ...item, sync } : item)) });
const why = (err: unknown) => i18n.t(err instanceof TypeError ? "alerts.offlineBody" : "alerts.failedBody");
const report = (err: unknown) => {
  if (!(err instanceof TypeError)) Sentry.captureException(err, { tags: { area: "promotions" } });
};

/** Starts or plans a promotion: listed at once, saved behind. */
export function sendPromotion(api: Api, userId: string, form: Pick<Promotion, "percent" | "from" | "to" | "products">, today: string) {
  const id = randomUUID();
  const { percent, from, to, products } = form;
  const running = from <= today;
  const alertId = `promotion:${id}`;
  set({ sent: [{ userId, id, percent, from, to, products, stopped: false, state: promotionState({ from, to, stopped: false }, today) }, ...store.sent] });
  const send = async () => {
    mark(id, { status: "sending" });
    alerts.success({ id: alertId, title: i18n.t(running ? "alerts.promotionStarted" : "alerts.promotionPlanned") });
    try {
      await twice(() => api(PATH, { method: "POST", json: { id, percent, from, to, products: products.map((product) => product.slug) } }));
      await refreshCatalog(api, [PATH]);
      drop(id);
    } catch (err) {
      // Someone else of the shop put one of them in a promotion meanwhile: this one can't start as it is.
      if (err instanceof ApiError && err.code === "taken") {
        drop(id);
        void refreshCatalog(api, [PATH]);
        alerts.warning({ id: alertId, title: i18n.t("alerts.promotionTaken"), message: i18n.t("alerts.promotionTakenBody") });
        return;
      }
      report(err);
      const retry = () => void send();
      mark(id, { status: "failed", retry });
      alerts.error({ id: alertId, title: i18n.t("alerts.promotionFailed"), message: why(err), action: { label: i18n.t("alerts.retry"), onPress: retry } });
    }
  };
  void send();
}

/** Ends a running promotion, or cancels a planned one. */
export async function stopPromotionSoon(api: Api, { id, state }: Pick<Promotion, "id" | "state">) {
  const alertId = `promotion:${id}`;
  set({ stopping: new Set([...store.stopping, id]) });
  alerts.success({ id: alertId, title: i18n.t(state === "coming" ? "alerts.promotionCancelled" : "alerts.promotionStopped") });
  try {
    await twice(() => api(`${PATH}/${id}/stop`, { method: "POST" }));
    await refreshCatalog(api, [PATH]);
  } catch (err) {
    report(err);
    alerts.error({ id: alertId, title: i18n.t("alerts.promotionStopFailed"), message: why(err), action: { label: i18n.t("alerts.retry"), onPress: () => void stopPromotionSoon(api, { id, state }) } });
  }
  set({ stopping: new Set([...store.stopping].filter((other) => other !== id)) });
}

const tag = (locale: MarketLocale) => (locale === "ar" ? "ar-u-nu-latn" : locale === "fr" ? "fr-FR" : "en-GB");
/** "26 Dec", of a whole day ("2026-12-26"). */
export const promoDay = (day: string, locale: MarketLocale, weekday = false) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString(tag(locale), { day: "numeric", month: "short", timeZone: "UTC", ...(weekday && { weekday: "short" as const }) });

/** "20% off until 1 Jan", or "from 3 Jan" before it starts. */
export const promoLine = ({ percent, from, to, running }: ListingPromotion, locale: MarketLocale) =>
  running ? i18n.t("market.promotions.until", { percent, day: promoDay(to, locale) }) : i18n.t("market.promotions.fromDay", { percent, day: promoDay(from, locale) });
