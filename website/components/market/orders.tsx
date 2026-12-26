"use client";

import { useAuth, useClerk } from "@clerk/nextjs";
import { formatMad, type OrderSummary } from "@neem/marketplace";
import Link from "next/link";
import { useEffect, useState } from "react";

import { asGuest, marketFetch, twice } from "@/lib/market/api";
import { guestOrders } from "@/lib/market/checkout-store";
import { signInPath } from "@/lib/market/return-path";

import { useMarket } from "./context";
import { formatDay } from "./dates";
import { StatusPill } from "./order-status";
import { CARD, Message, PRIMARY, Skeleton, TEXT_LINK, Thumb, TITLE } from "./parts";

/** The buyer's orders: those placed in this browser, and their account's once signed in. */
export function OrdersPage({ more }: { more?: React.ReactNode }) {
  const { t, web, locale, href } = useMarket();
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const clerk = useClerk();
  const [orders, setOrders] = useState<OrderSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isLoaded) return;
    let stopped = false;
    const tokens = guestOrders().map((order) => order.token);
    Promise.all([
      isSignedIn ? twice(() => marketFetch<{ orders: OrderSummary[] }>("orders", getToken)).then((answer) => answer.orders) : [],
      tokens.length > 0 ? twice(() => marketFetch<{ orders: OrderSummary[] }>("marketplace/orders", asGuest, { method: "POST", json: { tokens } })).then((answer) => answer.orders) : [],
    ])
      .then(([mine, guest]) => {
        if (stopped) return;
        const all = new Map([...guest, ...mine].map((order) => [order.number, order]));
        setOrders([...all.values()].sort((a, b) => b.placedAt.localeCompare(a.placedAt)));
      })
      .catch(() => !stopped && setFailed(true));
    return () => {
      stopped = true;
    };
  }, [isLoaded, isSignedIn, getToken, attempt]);

  return (
    <>
      <div className="mx-auto max-w-[760px]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className={TITLE}>{web("orders")}</h1>
          {isSignedIn && (
            <button type="button" onClick={() => void clerk.signOut({ redirectUrl: window.location.href })} className="h-11 text-[14px] font-medium text-foreground-muted hover:text-heading">
              {web("signOut")}
            </button>
          )}
        </div>
        <div className="mt-4">
          {orders === null && failed ? (
            <Message title={t("orders.loadFailed")} body={web("offline")}>
              <button
                type="button"
                onClick={() => {
                  setFailed(false);
                  setAttempt((n) => n + 1);
                }}
                className={PRIMARY}>
                {web("retry")}
              </button>
            </Message>
          ) : orders === null ? (
            <div role="status" aria-label={t("orders.loading")} className="space-y-3">
              <Skeleton className="h-24 rounded-xl" />
              <Skeleton className="h-24 rounded-xl" />
            </div>
          ) : orders.length === 0 ? (
            <Message title={t("orders.emptyTitle")} body={t("orders.emptyBody")}>
              <Link href={href("/explore")} className={PRIMARY}>
                {t("cart.explore")}
              </Link>
            </Message>
          ) : (
            <ul className="space-y-3">
              {orders.map((order) => (
                <li key={order.number}>
                  <Link href={href(`/orders/${order.ref}`)} className={`${CARD} flex items-center gap-4 p-4 hover:border-mark/40 sm:p-5`}>
                    <Thumb path={order.imagePath} icon={order.icon} size={64} />
                    <span className="min-w-0 flex-1">
                      <StatusPill status={order.status} />
                      <span className="mt-1.5 block truncate text-[15px] font-semibold text-heading">{order.shop.name}</span>
                      <span className="block text-[13px] text-foreground-muted">
                        <bdi>{order.number}</bdi> · {formatDay(order.placedAt, locale)} · {t(order.itemCount === 1 ? "cart.itemsOne" : "cart.itemsMany", { count: order.itemCount })}
                      </span>
                      <span className="mt-1 block text-[15px] font-semibold text-heading sm:hidden">{formatMad(order.total, locale)}</span>
                    </span>
                    <span className="hidden shrink-0 text-[15px] font-semibold text-heading sm:block">{formatMad(order.total, locale)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
        {/* After the orders themselves: most people order without an account. */}
        {isLoaded && !isSignedIn && (
          <p className="mt-6 text-center text-[14.5px] leading-relaxed text-foreground-muted">
            {web("signInOrders")}{" "}
            <Link href={href(signInPath(href("/orders")))} className={`inline-block py-2 ${TEXT_LINK}`}>
              {web("signIn")}
            </Link>
          </p>
        )}
      </div>
      {orders?.length === 0 && more}
    </>
  );
}
