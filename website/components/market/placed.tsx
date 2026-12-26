"use client";

import { useAuth } from "@clerk/nextjs";
import { formatMad, formatMoroccanPhone, whatsappUrl } from "@neem/marketplace";
import Link from "next/link";
import { useEffect } from "react";

import { CheckIcon } from "@/components/icons";
import { useMounted } from "@/lib/market/cart-store";
import { sendOrder, usePlacement } from "@/lib/market/checkout-store";

import { useMarket } from "./context";
import { OrderSteps } from "./order-steps";
import { CARD, Message, PRIMARY, SECONDARY, Skeleton, TEXT_LINK, TITLE } from "./parts";

/** After Place order: the wait in place, then one card per shop's order. */
export function PlacedPage() {
  const { t, web, locale, href } = useMarket();
  const { getToken, isLoaded } = useAuth();
  const mounted = useMounted();
  const placement = usePlacement();
  const state = placement?.state;

  // Reloaded while it was sending: send it again (the same request, so never twice).
  const waiting = state?.status === "placing";
  useEffect(() => {
    if (waiting && isLoaded) void sendOrder(getToken);
  }, [waiting, isLoaded, getToken]);

  if (mounted && !state)
    return (
      <Message title={web("noPlacement")} body={web("noPlacementBody")}>
        <Link href={href("/orders")} className={PRIMARY}>
          {web("orders")}
        </Link>
      </Message>
    );
  if (!mounted || !state || state.status === "placing")
    return (
      <div role="status" className="mx-auto max-w-[620px]">
        <h1 className={TITLE}>{t("placed.placingTitle")}</h1>
        <p className="mt-1.5 text-[15px] text-foreground-muted">{t("placed.placingBody")}</p>
        <Skeleton className="mt-6 h-36 rounded-xl" />
      </div>
    );
  if (state.status === "cart_changed")
    return (
      <Message title={t("placed.changedTitle")} body={t("placed.changedBody")}>
        <Link href={href("/cart")} className={PRIMARY}>
          {t("placed.backToCart")}
        </Link>
      </Message>
    );
  if (state.status === "too_many_waiting" || state.status === "phone_blocked") {
    const waiting = state.status === "too_many_waiting";
    return (
      <Message title={t(waiting ? "placed.waitingTitle" : "placed.blockedTitle")} body={t(waiting ? "placed.waitingBody" : "placed.blockedBody")}>
        <Link href={href(waiting ? "/orders" : "/contact")} className={PRIMARY}>
          {t(waiting ? "placed.seeOrders" : "placed.contact")}
        </Link>
        <Link href={href("/cart")} className={SECONDARY}>
          {t("placed.backToCart")}
        </Link>
      </Message>
    );
  }
  if (state.status === "failed")
    return (
      <Message title={t("placed.failedTitle")} body={state.offline ? web("offline") : t("placed.failedBody")}>
        <button type="button" onClick={() => void sendOrder(getToken)} className={PRIMARY}>
          {web("retry")}
        </button>
        <Link href={href("/cart")} className={SECONDARY}>
          {t("placed.backToCart")}
        </Link>
      </Message>
    );

  const { orders, phone } = state.result;
  const shownPhone = `\u2066${formatMoroccanPhone(phone).replaceAll(" ", "\u00A0")}\u2069`;
  return (
    <div className="mx-auto max-w-[620px]">
      <span className="flex size-14 items-center justify-center rounded-full bg-highlight text-mark">
        <CheckIcon size={28} strokeWidth={2.2} />
      </span>
      <h1 className={`mt-4 ${TITLE}`}>{orders.length === 1 ? t("placed.titleOne") : t("placed.titleMany", { count: orders.length })}</h1>
      <p className="mt-1.5 text-[15.5px] leading-relaxed text-foreground">{t(orders.length === 1 ? "placed.bodyOne" : "placed.bodyMany", { phone: shownPhone })}</p>
      <div className="mt-6">
        <OrderSteps current="placed" steps={(["placed", "confirmed", "shipped", "delivered"] as const).map((status) => ({ status, label: t(`orders.step.${status}`), date: null, done: status === "placed" }))} />
      </div>
      <ul className="mt-6 space-y-4">
        {orders.map((order) => (
          <li key={order.number} className={`${CARD} p-5`}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-[16px] font-semibold text-heading">{order.shop.name}</h2>
                <p className="text-[13.5px] text-foreground-muted">
                  {t("placed.orderNumber", { number: `\u2066${order.number}\u2069` })} · {t(order.itemCount === 1 ? "cart.itemsOne" : "cart.itemsMany", { count: order.itemCount })}
                </p>
              </div>
              <p className="text-end text-[16px] font-semibold text-heading">
                {formatMad(order.total, locale)}
                <span className="block text-[12.5px] font-normal text-foreground-muted">{t("placed.payOnDelivery")}</span>
              </p>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
              <Link href={href(`/orders/${order.token ?? order.number}`)} className={SECONDARY}>
                {web("viewOrder")}
              </Link>
              {order.shop.whatsapp && (
                <a href={whatsappUrl(order.shop.whatsapp, t("placed.whatsappText", { number: order.number }))} target="_blank" rel="noopener noreferrer" className={`flex min-h-11 items-center text-[14px] ${TEXT_LINK}`}>
                  {t("shopPage.whatsapp")}
                </a>
              )}
            </div>
          </li>
        ))}
      </ul>
      {orders.some((order) => order.token) && <p className="mt-4 text-[13.5px] leading-relaxed text-foreground-muted">{web("guestSaved")}</p>}
      <Link href={href("/market")} className={`${PRIMARY} mt-6 w-full`}>
        {t("placed.keepShopping")}
      </Link>
    </div>
  );
}
