"use client";

import { useCallback, useMemo, useState } from "react";

import { useLive } from "@/lib/live";
import type { Locale } from "@/lib/i18n";
import { ApiError, postInit } from "@/lib/seller/api";
import { wholeDay } from "@/lib/whole-day";
import { type ListingPromotion, type Promotion, promotionState, type ShopPromotions } from "@/neem/shared/marketplace/promotions";

import { type SellerApi, sendTwice, useSeller } from "./seller-context";

/** One just made shows at once (rule 6); a failed one waits for Try again. */
export type ShownPromotion = Promotion & { sync?: { status: "sending" } | { status: "failed"; retry: () => void } };
export type Promotions = {
  /** Null until read. */
  list: ShownPromotion[] | null;
  failed: boolean;
  load: () => void;
  send: (form: Pick<Promotion, "percent" | "from" | "to" | "products">, today: string) => void;
  stop: (promotion: Promotion) => void;
};

/** "20% off until 1 Jan", or "from 3 Jan" before it starts. */
export const promoLine = ({ percent, from, to, running }: ListingPromotion, t: (path: string, values?: Record<string, string | number>) => string, locale: Locale) =>
  running ? t("market.promotions.until", { percent, day: wholeDay(to, locale) }) : t("market.promotions.fromDay", { percent, day: wholeDay(from, locale) });

/** The shop's promotions, kept while the sections change (part of `useShopData`). */
export function usePromotions(api: SellerApi): Promotions {
  const { t, say } = useSeller();
  const [read, setRead] = useState<{ promotions: Promotion[] | null; failed: boolean }>({ promotions: null, failed: false });
  const [sent, setSent] = useState<ShownPromotion[]>([]);
  const [stopping, setStopping] = useState<ReadonlySet<string>>(new Set());

  const reload = useCallback(
    () =>
      api<ShopPromotions>("my-shop/promotions")
        .then(({ promotions }) => setRead({ promotions, failed: false }))
        .catch(() => setRead((now) => ({ ...now, failed: now.promotions === null }))),
    [api],
  );
  const load = useCallback(() => void reload(), [reload]);
  const opened = read.promotions !== null;
  useLive((change) => {
    if (opened && (change === null || (change.scope === "shop" && change.what === "products"))) load();
  });

  const failed = useCallback(
    (id: string, title: string, err: unknown, retry: () => void) => say({ id, tone: "bad", title, body: t(err instanceof ApiError ? "alerts.failedBody" : "alerts.offlineBody"), action: { label: t("alerts.retry"), run: retry } }),
    [say, t],
  );

  const send = useCallback<Promotions["send"]>(
    ({ percent, from, to, products }, today) => {
      const id = crypto.randomUUID();
      const notice = `promotion:${id}`;
      const mark = (sync: ShownPromotion["sync"]) => setSent((all) => all.map((item) => (item.id === id ? { ...item, sync } : item)));
      const drop = () => setSent((all) => all.filter((item) => item.id !== id));
      setSent((all) => [{ id, percent, from, to, products, stopped: false, state: promotionState({ from, to, stopped: false }, today) }, ...all]);
      const go = () => {
        mark({ status: "sending" });
        say({ id: notice, tone: "good", title: t(from <= today ? "alerts.promotionStarted" : "alerts.promotionPlanned") });
        sendTwice(() => api("my-shop/promotions", postInit({ id, percent, from, to, products: products.map((product) => product.slug) })))
          .then(reload)
          .then(drop)
          .catch((err: unknown) => {
            // Someone else of the shop put one of them in a promotion meanwhile.
            if (err instanceof ApiError && err.code === "taken") {
              drop();
              load();
              say({ id: notice, tone: "warning", title: t("alerts.promotionTaken"), body: t("alerts.promotionTakenBody") });
              return;
            }
            mark({ status: "failed", retry: go });
            failed(notice, t("alerts.promotionFailed"), err, go);
          });
      };
      go();
    },
    [api, failed, load, reload, say, t],
  );

  const stop = useCallback<Promotions["stop"]>(
    ({ id, state }) => {
      const notice = `promotion:${id}`;
      const release = () => setStopping((all) => new Set([...all].filter((other) => other !== id)));
      const go = () => {
        setStopping((all) => new Set([...all, id]));
        say({ id: notice, tone: "good", title: t(state === "coming" ? "alerts.promotionCancelled" : "alerts.promotionStopped") });
        sendTwice(() => api(`my-shop/promotions/${id}/stop`, postInit({})))
          .then(reload)
          .then(release)
          .catch((err: unknown) => {
            release();
            failed(notice, t("alerts.promotionStopFailed"), err, go);
          });
      };
      go();
    },
    [api, failed, reload, say, t],
  );

  return useMemo(() => {
    const kept = read.promotions?.map((item) => (stopping.has(item.id) && item.state !== "ended" ? { ...item, state: "ended" as const, stopped: true } : item));
    return { list: kept ? [...sent.filter((mine) => !kept.some((item) => item.id === mine.id)), ...kept] : null, failed: read.failed, load, send, stop };
  }, [read, sent, stopping, load, send, stop]);
}
