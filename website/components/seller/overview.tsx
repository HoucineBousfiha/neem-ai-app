"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { ArrowRightIcon } from "@/components/icons";
import { CARD, PRIMARY, Skeleton, TEXT_LINK } from "@/components/market/parts";
import { useLive } from "@/lib/live";
import type { ShopOrdersResponse } from "@/lib/seller/api";
import { RETURN_NEEDS_SHOP } from "@/neem/shared/marketplace/returns";

import { OrderRow } from "./orders";
import { LoadFailed } from "./parts";
import { useSeller, useShopData } from "./seller-context";
import { ShopStatus } from "./shop-status";

type State = { status: "loading" } | { status: "ready"; fresh: ShopOrdersResponse; active: ShopOrdersResponse } | { status: "error" };

/** How many orders to show here before "See all orders". */
const SHOWN = 6;

/**
 * The seller area's first page (PLAN.md 7.6): what waits for the shop now, in one list (orders to
 * confirm, returns to answer, products to look at), beside its numbers. A shop with nothing on sale
 * starts with its first product.
 */
export function SellerOverview() {
  const { t, w, href, locale } = useSeller();
  const { api, shop, products, loadProducts, setFresh } = useShopData();
  const [state, setState] = useState<State>({ status: "loading" });

  const load = useCallback(
    () =>
      Promise.all([api<ShopOrdersResponse>("my-shop/orders?tab=new"), api<ShopOrdersResponse>("my-shop/orders?tab=active")])
        .then(([fresh, active]) => {
          setState({ status: "ready", fresh, active });
          setFresh(fresh.counts.new);
        })
        .catch(() => setState((now) => (now.status === "ready" ? now : { status: "error" }))),
    [api, setFresh],
  );
  useEffect(() => {
    load();
    loadProducts();
  }, [load, loadProducts]);
  useLive((change) => {
    if (change === null || (change.scope === "shop" && change.what === "orders")) void load();
  });

  const number = (value: number) => value.toLocaleString(locale === "ar" ? "ar-u-nu-latn" : locale);
  const ready = state.status === "ready" ? state : null;
  const listings = products.status === "ready" ? products.listings : null;
  const having = (name: string) => listings?.filter((item) => item.state === name).length ?? 0;
  const refused = having("rejected");
  const soldOut = having("sold_out");
  const orders = ready
    ? [
        ...ready.fresh.orders.map((order) => ({ order, tab: "new" })),
        ...ready.active.orders.filter((order) => order.returnStatus && RETURN_NEEDS_SHOP.includes(order.returnStatus)).map((order) => ({ order, tab: "active" })),
      ]
    : [];
  const waiting = [
    ...(refused > 0 ? [{ label: w.refused, hint: w.refusedHint, count: refused, to: "/seller/products?state=attention" }] : []),
    ...(soldOut > 0 ? [{ label: w.soldOut, hint: w.soldOutHint, count: soldOut, to: "/seller/products?state=sold_out" }] : []),
  ];
  const facts = [
    { label: w.inProgress, value: ready?.fresh.counts.active, to: "/seller/orders?tab=active" },
    { label: w.done, value: ready?.fresh.counts.done, to: "/seller/orders?tab=done" },
    { label: t("market.listing.state.live"), value: listings ? having("live") : undefined, to: "/seller/products?state=live" },
  ];

  return (
    <div>
      <h1 className="sr-only">{w.nav.overview}</h1>
      {shop && shop.status !== "approved" && <ShopStatus className="mb-6" />}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section aria-labelledby="todo" className="min-w-0">
          <PageTitle id="todo">{w.todo}</PageTitle>
          {state.status === "error" ? (
            <LoadFailed
              text={t("market.sellerOrders.loadFailed")}
              onRetry={() => {
                setState({ status: "loading" });
                load();
              }}
            />
          ) : !ready || products.status === "loading" ? (
            <Skeleton className="h-[260px] rounded-xl" />
          ) : listings?.length === 0 && orders.length === 0 ? (
            <div className={`${CARD} px-6 py-10 text-center`}>
              <h3 className="text-[20px] font-semibold text-heading">{w.firstProduct}</h3>
              <p className="mx-auto mt-2 max-w-[440px] text-[15px] leading-relaxed text-foreground-muted">{t("market.listing.emptyBody")}</p>
              <Link href={href("/seller/products/add")} className={`${PRIMARY} mt-5`}>
                {t("market.listing.add")}
              </Link>
            </div>
          ) : orders.length + waiting.length === 0 ? (
            <p className={`${CARD} px-6 py-10 text-center text-[15px] text-foreground-muted`}>{w.allCaughtUp}</p>
          ) : (
            <ul className={`${CARD} divide-y divide-line overflow-hidden`}>
              {orders.slice(0, SHOWN).map(({ order, tab }) => (
                <li key={order.number}>
                  <OrderRow order={order} href={href(`/seller/orders?tab=${tab}&order=${encodeURIComponent(order.number)}`)} />
                </li>
              ))}
              {orders.length > SHOWN && (
                <li>
                  <Link href={href("/seller/orders")} className={`flex h-12 items-center px-5 text-[14.5px] ${TEXT_LINK}`}>
                    {w.seeAll}
                  </Link>
                </li>
              )}
              {waiting.map((item) => (
                <li key={item.to}>
                  <Link href={href(item.to)} className="group flex items-center gap-4 px-5 py-4 hover:bg-surface-muted">
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-accent/20 text-[17px] font-semibold text-heading tabular-nums">{number(item.count)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-semibold text-heading">{item.label}</span>
                      <span className="block text-[13.5px] text-foreground-muted">{item.hint}</span>
                    </span>
                    <ArrowRightIcon size={16} className="shrink-0 text-foreground-muted group-hover:text-mark rtl:-scale-x-100" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="glance" className="min-w-0">
          <PageTitle id="glance">{w.glance}</PageTitle>
          <ul className={`${CARD} divide-y divide-line overflow-hidden`}>
            {facts.map((fact) => (
              <li key={fact.to}>
                <Link href={href(fact.to)} className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-surface-muted">
                  <span className="text-[14.5px] text-foreground">{fact.label}</span>
                  {fact.value === undefined ? state.status === "error" || products.status === "error" ? <span className="text-foreground-muted">–</span> : <Skeleton className="h-7 w-8" /> : <span className="text-[22px] leading-7 font-semibold text-heading tabular-nums">{number(fact.value)}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

function PageTitle({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="mb-4 flex min-h-9 items-end text-[20px] leading-tight font-semibold text-heading sm:text-[22px]">
      {children}
    </h2>
  );
}
