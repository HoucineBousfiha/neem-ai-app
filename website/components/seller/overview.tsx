"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { apiFetch, type ShopOrdersResponse } from "@/lib/seller/api";
import { RETURN_NEEDS_SHOP } from "@/neem/shared/marketplace/returns";

import { OrderRow } from "./orders";
import { LoadFailed, PageHeader } from "./parts";
import { useSeller } from "./seller-context";

type State = { status: "loading" } | { status: "ready"; fresh: ShopOrdersResponse; active: ShopOrdersResponse } | { status: "error" };

/**
 * The seller area's first page (PLAN.md 7.6): where the shop stands when it isn't live, then what
 * needs the shop now (new orders to confirm, returns to answer), then its orders by tab.
 */
export function SellerOverview() {
  const { getToken } = useAuth();
  const { t, w, href, locale } = useSeller();
  const [state, setState] = useState<State>({ status: "loading" });

  const fetchAll = useCallback(
    () =>
      Promise.all([apiFetch<ShopOrdersResponse>("my-shop/orders?tab=new", getToken), apiFetch<ShopOrdersResponse>("my-shop/orders?tab=active", getToken)])
        .then(([fresh, active]) => setState({ status: "ready", fresh, active }))
        .catch(() => setState({ status: "error" })),
    [getToken],
  );

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const ready = state.status === "ready" ? state : null;
  const returns = ready ? ready.active.orders.filter((order) => order.returnStatus && RETURN_NEEDS_SHOP.includes(order.returnStatus)) : [];
  const needs = ready ? [...ready.fresh.orders.map((order) => ({ order, tab: "new" as const })), ...returns.map((order) => ({ order, tab: "active" as const }))] : [];
  const number = (value: number | undefined) => (value === undefined ? null : value.toLocaleString(locale === "ar" ? "ar-u-nu-latn" : locale));

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={w.nav.overview} intro={w.overviewIntro} />
      <ShopStatus />
      {state.status === "error" ? (
        <LoadFailed text={t("market.sellerOrders.loadFailed")} onRetry={() => (setState({ status: "loading" }), fetchAll())} />
      ) : (
        <>
          <section aria-labelledby="needs" className="flex flex-col gap-3">
            <h2 id="needs" className="text-[14px] font-semibold text-heading">
              {w.needsYou}
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Tile label={w.toConfirm} hint={w.toConfirmHint} value={number(ready?.fresh.counts.new)} href={href("/seller/orders?tab=new")} highlight />
              <Tile label={w.returnsWaiting} hint={w.returnsHint} value={ready ? number(returns.length) : null} href={href("/seller/orders?tab=active")} highlight />
            </div>
            {ready &&
              (needs.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line p-6 text-center text-[14.5px] text-foreground-muted">{w.allCaughtUp}</p>
              ) : (
                <div className="flex flex-col gap-2">
                  <span className="text-[12.5px] text-foreground-muted">{w.oldestFirst}</span>
                  <ul className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface">
                    {needs.slice(0, 6).map(({ order, tab }, index) => (
                      <li key={order.number} className={index > 0 ? "border-t border-line" : ""}>
                        <OrderRow order={order} href={href(`/seller/orders?tab=${tab}&order=${encodeURIComponent(order.number)}`)} />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
          </section>
          <section aria-labelledby="orders" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-4">
              <h2 id="orders" className="text-[14px] font-semibold text-heading">
                {w.yourOrders}
              </h2>
              <Link href={href("/seller/orders")} className="text-[13.5px] font-semibold text-mark hover:underline">
                {w.seeAll}
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Tile label={w.inProgress} value={number(ready?.fresh.counts.active)} href={href("/seller/orders?tab=active")} />
              <Tile label={w.done} value={number(ready?.fresh.counts.done)} href={href("/seller/orders?tab=done")} />
            </div>
          </section>
        </>
      )}
    </div>
  );
}

/** The shop's review state, when buyers can't see it yet (or anymore). */
function ShopStatus() {
  const { t, w, shop } = useSeller();
  if (!shop || shop.status === "approved") return null;
  const text =
    shop.status === "rejected"
      ? { title: t("market.myShop.rejectedTitle"), body: shop.reviewNote ?? t("market.myShop.rejectedNoNote") }
      : shop.status === "suspended"
        ? { title: t("market.myShop.suspendedTitle"), body: t("market.myShop.suspendedBody") }
        : { title: t("market.myShop.pendingTitle"), body: t("market.myShop.pendingBody") };
  return (
    <section aria-label={w.shopStatus} className={`flex flex-col gap-1.5 rounded-xl p-5 ${shop.status === "pending" || shop.status === "draft" ? "border border-line bg-surface" : "bg-danger/10"}`}>
      <p className="text-[15px] font-semibold text-heading">{text.title}</p>
      <p dir="auto" className="text-[14px] leading-relaxed text-foreground-muted">
        {text.body}
      </p>
    </section>
  );
}

function Tile({ label, hint, href, value, highlight = false }: { label: string; hint?: string; href: string; value: string | null; highlight?: boolean }) {
  const waiting = highlight && value !== null && value !== "0";
  return (
    <Link href={href} className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-5 transition-colors hover:border-mark/40">
      <span className="flex items-center justify-between gap-3">
        <span className="text-[14px] font-medium text-heading">{label}</span>
        {waiting && <span className="h-2 w-2 rounded-full bg-mark" aria-hidden="true" />}
      </span>
      {value === null ? (
        <span className="h-10 w-16 animate-pulse rounded-xl bg-surface-muted" aria-hidden="true" />
      ) : (
        <span className="text-[30px] font-semibold leading-none tabular-nums text-heading">{value}</span>
      )}
      {hint && <span className="text-[12.5px] text-foreground-muted">{hint}</span>}
    </Link>
  );
}
