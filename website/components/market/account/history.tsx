"use client";

import { useAuth } from "@clerk/nextjs";
import type { HistoryKind } from "@neem/lib/server/marketplace/visits";
import { pickLocalized } from "@neem/marketplace";
import Link from "next/link";
import { useState } from "react";

import type { Locale } from "@/lib/i18n";
import { clearHistory, useBrowsingHistory } from "@/lib/market/history-store";

import { useMarket } from "../context";
import { Dialog } from "../dialog";
import { CARD, CardSkeletons, GRID_BESIDE, RatingStar, SECONDARY, ShopLogo, TEXT_LINK } from "../parts";
import { ProductCard } from "../product-card";
import { AccountFrame } from "./account-frame";
import { LineTabs, LoadFailed, Nothing } from "./states";

/** Every product and shop opened, by day, newest first, to find one again. For guests too, in this browser. */
export function HistoryPage() {
  const { t, href, city, locale, notify } = useMarket();
  const { isSignedIn } = useAuth();
  const [kind, setKind] = useState<HistoryKind>("products");
  const [asking, setAsking] = useState(false);
  const history = useBrowsingHistory(city);
  const visits = history[kind];

  const clear = async () => {
    setAsking(false);
    notify({ id: "history", tone: "good", title: t("history.clearedTitle") });
    if (!(await clearHistory(kind, isSignedIn === true))) notify({ id: "history", tone: "bad", title: t("history.clearFailedTitle"), body: t("history.clearFailedBody") });
  };

  return (
    <AccountFrame
      title={t("history.title")}
      action={
        visits.length > 0 && (
          <button type="button" onClick={() => setAsking(true)} className={`h-11 px-1 text-[14.5px] ${TEXT_LINK}`}>
            {t("history.clear")}
          </button>
        )
      }>
      <LineTabs
        label={t("history.title")}
        value={kind}
        onChange={setKind}
        tabs={[
          { value: "products", label: t("history.products"), count: history.products.length },
          { value: "shops", label: t("history.shops"), count: history.shops.length },
        ]}
      />
      {history.status === "loading" ? (
        <CardSkeletons count={5} className={GRID_BESIDE} />
      ) : history.status === "error" ? (
        <LoadFailed title={t("history.title")} retry={() => void history.refresh().catch(() => {})} />
      ) : visits.length === 0 ? (
        <Nothing
          title={t(kind === "products" ? "history.emptyProducts" : "history.emptyShops")}
          body={t(kind === "products" ? "history.emptyProductsBody" : "history.emptyShopsBody")}
          to={href(kind === "products" ? "/explore" : "/market")}
          action={t("cart.explore")}
        />
      ) : kind === "products" ? (
        byDay(history.products, locale, t).map((day) => (
          <Day key={day.name} name={day.name}>
            <div className={GRID_BESIDE}>
              {day.visits.map(({ card }) => (
                <ProductCard key={card.slug} product={card} />
              ))}
            </div>
          </Day>
        ))
      ) : (
        byDay(history.shops, locale, t).map((day) => (
          <Day key={day.name} name={day.name}>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {day.visits.map(({ shop }) => (
                <li key={shop.slug}>
                  <Link href={href(`/shops/${shop.slug}`)} className={`${CARD} flex h-full items-center gap-3.5 p-4 hover:border-mark/40`}>
                    <ShopLogo name={shop.name} path={shop.logoPath} size={48} />
                    <span className="min-w-0 flex-1">
                      <span dir="auto" className="block truncate text-[15.5px] font-semibold text-heading rtl:text-right">
                        {shop.name}
                      </span>
                      <span className="mt-0.5 flex items-center gap-2 text-[13px] text-foreground-muted">
                        {shop.city && <span className="truncate">{pickLocalized(shop.city, locale)}</span>}
                        {shop.ratingAvg !== null && (
                          <span className="flex shrink-0 items-center gap-1 font-medium text-foreground">
                            <RatingStar size={12} /> {(shop.ratingAvg / 100).toFixed(1)}
                          </span>
                        )}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Day>
        ))
      )}
      <Dialog
        open={asking}
        title={t(kind === "products" ? "history.clearProductsTitle" : "history.clearShopsTitle")}
        onClose={() => setAsking(false)}
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={() => setAsking(false)} className={SECONDARY}>
              {t("quickAdd.close")}
            </button>
            <button type="button" onClick={() => void clear()} className={`${SECONDARY} text-danger`}>
              {t("history.clear")}
            </button>
          </div>
        }>
        <p className="text-[15px] leading-relaxed text-foreground">{t("history.clearBody")}</p>
      </Dialog>
    </AccountFrame>
  );
}

/** Visits (newest first) gathered under the day they were made. */
function byDay<V extends { at: number }>(visits: V[], locale: Locale, t: (path: string) => string) {
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const nameOf = (at: number) => {
    const day = new Date(at);
    if (day.toDateString() === today.toDateString()) return t("history.today");
    if (day.toDateString() === yesterday.toDateString()) return t("history.yesterday");
    return day.toLocaleDateString(locale === "ar" ? "ar-u-nu-latn" : locale, { weekday: "long", day: "numeric", month: "long" });
  };
  const days: { name: string; visits: V[] }[] = [];
  for (const visit of visits) {
    const name = nameOf(visit.at);
    const last = days.at(-1);
    if (last?.name === name) last.visits.push(visit);
    else days.push({ name, visits: [visit] });
  }
  return days;
}

const Day = ({ name, children }: { name: string; children: React.ReactNode }) => (
  <section className="mt-6 first-of-type:mt-0">
    <h2 className="mb-3 text-[16px] font-semibold text-heading">{name}</h2>
    {children}
  </section>
);
