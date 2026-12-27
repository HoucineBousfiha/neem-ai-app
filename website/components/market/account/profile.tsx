"use client";

import { BUYER_ORDER_TABS, buyerTabOf } from "@neem/marketplace";
import Link from "next/link";

import { ArrowRightIcon, CheckIcon, CloseIcon, PhoneIcon, TruckIcon } from "@/components/icons";
import { useBrowsingHistory } from "@/lib/market/history-store";
import { useResource } from "@/lib/market/resource";

import { useMarket } from "../context";
import { CARD, PRIMARY, Skeleton, TEXT_LINK } from "../parts";
import { ProductRail } from "../product-card";
import { AccountFrame } from "./account-frame";
import { Count } from "./account-menu";
import { Avatar } from "./avatar";
import { useMember } from "./member";
import { usePersonal } from "./personal";
import { type ShopState, usePlaces } from "./places";
import { useBuyerOrders } from "./use-orders";

const RECENT = 12;
const ORDER_ICONS = { placed: PhoneIcon, active: TruckIcon, delivered: CheckIcon, closed: CloseIcon } as const;
const SHOP_WORDS = { draft: "statusPending", pending: "statusPending", approved: "statusApproved", rejected: "statusRejected", suspended: "statusSuspended" } as const;

/** Profile, as the app's tab: who they are, their orders by where they stand, their places, then what they viewed. */
export function ProfilePage({ more }: { more?: React.ReactNode }) {
  const { t, href, everyCityWord } = useMarket();
  const recent = useBrowsingHistory(everyCityWord).products.slice(0, RECENT);
  return (
    <>
      <AccountFrame title={t("profile.title")}>
        <Who />
        <MyOrders />
        <Places />
        {recent.length > 0 && (
        <section className="mt-8">
          <div className="mb-3.5 flex items-center justify-between gap-4">
            <h2 className="text-[19px] font-semibold text-heading sm:text-[21px]">{t("home.recent")}</h2>
            <Link href={href("/account/history")} className={`flex h-11 items-center gap-1.5 text-[14px] ${TEXT_LINK}`}>
              {t("home.seeAll")} <ArrowRightIcon size={15} className="rtl:-scale-x-100" />
            </Link>
          </div>
          <ProductRail products={recent.map((visit) => visit.card)} />
        </section>
      )}
      </AccountFrame>
      {more}
    </>
  );
}

function Who() {
  const { t, web, href, requireAccount } = useMarket();
  const p = usePersonal();
  const member = useMember();
  const me = useResource<{ isPro: boolean }>("me");
  if (member.status === "loading")
    return (
      <div className="flex items-center gap-4 py-1 lg:hidden" aria-busy="true">
        <Skeleton className="size-16 rounded-full" />
        <span className="space-y-2.5">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3.5 w-20" />
        </span>
      </div>
    );
  if (member.status === "guest")
    return (
      <section className={`${CARD} flex flex-col items-start gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6`}>
        <div className="max-w-[460px]">
          <h2 className="text-[19px] leading-snug font-semibold text-balance text-heading">{web("guestTitle")}</h2>
          <p className="mt-1.5 text-[14.5px] leading-relaxed text-pretty text-foreground-muted">{t("profile.guestBody")}</p>
        </div>
        <button type="button" onClick={() => requireAccount({ kind: "account" })} className={`${PRIMARY} shrink-0 max-sm:w-full`}>
          {t("profile.signIn")}
        </button>
      </section>
    );
  return (
    <Link href={href("/account/settings")} className="group flex w-fit max-w-full items-center gap-4 rounded-xl py-1 pe-4 lg:hidden">
      <Avatar name={member.firstName} photo={member.photo} size={64} />
      <span className="min-w-0">
        <span dir="auto" className="block truncate text-[21px] leading-tight font-semibold text-heading underline-offset-4 group-hover:underline rtl:text-right">
          {member.name}
        </span>
        <span className="mt-1 block truncate text-[14px] text-foreground-muted">{me.data ? p(me.data.isPro ? "menu.planPlus" : "menu.planFree") : "\u00a0"}</span>
      </span>
    </Link>
  );
}

/** The orders by where they stand, with how many wait. */
function MyOrders() {
  const { t, href } = useMarket();
  const state = useBuyerOrders();
  const waiting = (tab: string) => (state.status === "ready" && (tab === "placed" || tab === "active") ? state.orders.filter((order) => buyerTabOf(order.status) === tab).length : 0);
  return (
    <section className={`${CARD} mt-5 p-2 pt-4 sm:p-3 sm:pt-5 lg:first:mt-0`}>
      <div className="flex items-baseline justify-between gap-4 px-3">
        <h2 className="text-[17px] font-semibold text-heading">{t("profile.myOrders")}</h2>
        <Link href={href("/orders")} className={`py-1 text-[14px] ${TEXT_LINK}`}>
          {t("profile.viewAll")}
        </Link>
      </div>
      <ul className="mt-1 grid grid-cols-4">
        {BUYER_ORDER_TABS.filter((tab) => tab !== "all").map((tab) => {
          const Icon = ORDER_ICONS[tab];
          const count = waiting(tab);
          return (
            <li key={tab}>
              <Link href={`${href("/orders")}?tab=${tab}`} className="flex h-full min-h-[84px] flex-col items-center justify-start gap-2 rounded-lg px-1 pt-3 pb-2 text-center text-[13px] leading-tight text-foreground hover:bg-surface-muted hover:text-heading">
                <span className="relative text-mark">
                  <Icon size={24} />
                  {count > 0 && (
                    <span className="absolute -end-3.5 -top-2">
                      <Count count={count} />
                    </span>
                  )}
                </span>
                {t(`orders.tab.${tab}`)}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Where each of their things is. On a computer the side menu already leads there: only what adds something stays. */
function Places() {
  const { t, href } = useMarket();
  const places = usePlaces();
  const shop = useResource<ShopState>("my-shop").data?.shop;
  const hint = (path: string) =>
    path === "/seller" ? (shop ? `${t("myShop.title")} · ${t(`myShop.${SHOP_WORDS[shop.status]}`)}` : t("myShop.openHint")) : path === "/account/messages" ? t("chat.buyerHint") : path === "/account/history" ? t("history.hint") : path === "/simulate" ? t("simulate.historyBody") : path === "/account/routine" ? t("profile.routineHint") : null;
  return (
    <ul className={`${CARD} mt-3 divide-y divide-line overflow-hidden lg:hidden`}>
      {places
        .filter((place) => place.path !== "/account" && place.path !== "/orders")
        .map(({ path, label, Icon, count }) => (
          <li key={path}>
            <Link href={href(path)} className="flex min-h-14 items-center gap-3.5 px-4 py-2.5 hover:bg-surface-muted">
              <Icon size={21} className="shrink-0 text-mark" />
              <span className="min-w-0 flex-1">
                <span dir="auto" className="block truncate text-[15.5px] font-medium text-heading rtl:text-right">
                  {label}
                </span>
                {hint(path) && <span className="block truncate text-[13px] text-foreground-muted">{hint(path)}</span>}
              </span>
              {count > 0 && <Count count={count} />}
              <ArrowRightIcon size={15} className="shrink-0 text-foreground-muted rtl:-scale-x-100" />
            </Link>
          </li>
        ))}
    </ul>
  );
}
