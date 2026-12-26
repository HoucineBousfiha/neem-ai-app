"use client";

import { useAuth } from "@clerk/nextjs";
import { BUYER_ORDER_TABS, type BuyerOrderTab, buyerTabOf, formatMad, type OrderSummary } from "@neem/marketplace";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { AccountFrame } from "./account/account-frame";
import { LineTabs, LoadFailed, Nothing } from "./account/states";
import { useBuyerOrders } from "./account/use-orders";
import { useMarket } from "./context";
import { formatDay } from "./dates";
import { StatusPill } from "./order-status";
import { CARD, Skeleton, TEXT_LINK, Thumb } from "./parts";

/** The buyer's orders by where they stand: those placed in this browser, and their account's once signed in. */
export function OrdersPage({ more }: { more?: React.ReactNode }) {
  const { t, web, href, requireAccount } = useMarket();
  const { isLoaded, isSignedIn } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const tab = BUYER_ORDER_TABS.find((value) => value === params.get("tab")) ?? "all";
  const state = useBuyerOrders();
  const all = state.status === "ready" ? state.orders : [];
  const orders = all.filter((order) => tab === "all" || buyerTabOf(order.status) === tab);
  const none = state.status === "ready" && all.length === 0;
  const count = (value: BuyerOrderTab) => (value === "placed" || value === "active" ? all.filter((order) => buyerTabOf(order.status) === value).length : undefined);

  return (
    <>
      <AccountFrame title={t("profile.myOrders")}>
        {!none && (
          <LineTabs
            label={t("profile.myOrders")}
            value={tab}
            tabs={BUYER_ORDER_TABS.map((value) => ({ value, label: t(`orders.tab.${value}`), count: count(value) }))}
            onChange={(value) => router.replace(value === "all" ? href("/orders") : `${href("/orders")}?tab=${value}`, { scroll: false })}
          />
        )}
        {state.status === "error" ? (
          <LoadFailed title={t("orders.loadFailed")} retry={state.reload} />
        ) : state.status === "loading" ? (
          <div role="status" aria-label={t("orders.loading")} className="space-y-3">
            <Skeleton className="h-28 rounded-xl" />
            <Skeleton className="h-28 rounded-xl" />
            <Skeleton className="h-28 rounded-xl" />
          </div>
        ) : none ? (
          <Nothing title={t("orders.emptyTitle")} body={t("orders.emptyBody")} to={href("/explore")} action={t("cart.explore")} />
        ) : orders.length === 0 ? (
          <Nothing title={t("orders.tabEmpty")} body={t("orders.tabEmptyBody")} />
        ) : (
          <ul className="space-y-3">
            {orders.map((order) => (
              <li key={order.number}>
                <OrderLine order={order} />
              </li>
            ))}
          </ul>
        )}
        {/* After the orders themselves: most people order without an account. */}
        {isLoaded && !isSignedIn && (
          <p className="mt-6 text-center text-[14.5px] leading-relaxed text-foreground-muted">
            {web("signInOrders")}{" "}
            <button type="button" onClick={() => requireAccount({ kind: "orders" })} className={`inline-block py-2 ${TEXT_LINK}`}>
              {web("signIn")}
            </button>
          </p>
        )}
      </AccountFrame>
      {none && more}
    </>
  );
}

function OrderLine({ order }: { order: OrderSummary }) {
  const { t, locale, href } = useMarket();
  const total = formatMad(order.total, locale);
  return (
    <Link href={href(`/orders/${order.ref}`)} className={`${CARD} flex items-center gap-4 p-4 hover:border-mark/40 sm:p-5`}>
      <Thumb path={order.imagePath} icon={order.icon} size={72} />
      <span className="min-w-0 flex-1">
        <StatusPill status={order.status} />
        <span dir="auto" className="mt-1.5 block truncate text-[15.5px] font-semibold text-heading rtl:text-right">
          {order.shop.name}
        </span>
        <span className="block text-[13.5px] text-foreground-muted">
          <bdi>{order.number}</bdi> · {formatDay(order.placedAt, locale)} · {t(order.itemCount === 1 ? "cart.itemsOne" : "cart.itemsMany", { count: order.itemCount })}
        </span>
        <span className="mt-1 block text-[15px] font-semibold text-heading sm:hidden">{total}</span>
      </span>
      <span className="hidden shrink-0 text-[16px] font-semibold text-heading sm:block">{total}</span>
    </Link>
  );
}
