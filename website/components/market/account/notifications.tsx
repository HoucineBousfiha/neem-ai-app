"use client";

import type { InboxNotificationData } from "@neem/db/schema";
import { formatMad } from "@neem/marketplace";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { BoxIcon, CalendarIcon, ChatIcon, CloseIcon, InfoIcon, ReturnIcon, SparklesIcon, StoreIcon, TruckIcon } from "@/components/icons";
import type { Locale } from "@/lib/i18n";
import { accountFetch, changeResource, useResource } from "@/lib/market/resource";
import type { T } from "@/lib/market/t";

import { useMarket } from "../context";
import { Dialog } from "../dialog";
import { CARD, SECONDARY, Skeleton, TEXT_LINK } from "../parts";
import { AccountFrame, SignInCard } from "./account-frame";
import { useMember } from "./member";
import { usePersonal } from "./personal";
import { LoadFailed, Nothing } from "./states";

type Item = { id: string; data: InboxNotificationData; read: boolean; createdAt: string };
export type Inbox = { notifications: Item[]; unread: number };

/** The account's inbox, the same as in the app: read or cleared on one, it is on the other. */
export function NotificationsPage() {
  const { t, web, href, notify, locale } = useMarket();
  const p = usePersonal();
  const router = useRouter();
  const member = useMember();
  const inbox = useResource<Inbox>("notifications");
  const [asking, setAsking] = useState(false);

  const change = (next: (inbox: Inbox) => Inbox, request: { path: string; method: string; json?: unknown }) =>
    void changeResource<Inbox>("notifications", next, () => accountFetch(request.path, request)).catch(() => notify({ id: "inbox", tone: "bad", title: t("alerts.offlineBody") }));
  const counted = (notifications: Item[]): Inbox => ({ notifications, unread: notifications.filter((item) => !item.read).length });
  const read = (item: Item) => {
    if (!item.read) change((now) => counted(now.notifications.map((one) => (one.id === item.id ? { ...one, read: true } : one))), { path: `notifications/${item.id}`, method: "PATCH", json: { read: true } });
  };
  const open = (item: Item) => {
    read(item);
    const to = placeOf(item.data);
    if (to) router.push(href(to));
  };
  const list = inbox.data?.notifications ?? [];

  return (
    <AccountFrame
      title={p("inbox.title")}
      action={
        list.length > 0 && (
          <span className="flex gap-5">
            {inbox.data!.unread > 0 && (
              <button type="button" onClick={() => change((now) => counted(now.notifications.map((one) => ({ ...one, read: true }))), { path: "notifications", method: "PATCH", json: { read: true } })} className={`h-11 text-[14.5px] ${TEXT_LINK}`}>
                {p("inbox.readAll")}
              </button>
            )}
            <button type="button" onClick={() => setAsking(true)} className="h-11 text-[14.5px] font-medium text-foreground-muted hover:text-heading">
              {p("inbox.clearAll")}
            </button>
          </span>
        )
      }>
      {member.status === "guest" ? (
        <SignInCard title={web("inboxGuest")} body={web("inboxGuestBody")} />
      ) : inbox.status === "error" ? (
        <LoadFailed title={p("inbox.loadFailed")} retry={() => void inbox.reload()} />
      ) : inbox.status === "loading" ? (
        <div className="space-y-2.5" aria-busy="true">
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
        </div>
      ) : list.length === 0 ? (
        <Nothing title={p("inbox.emptyTitle")} body={p("inbox.emptyBody")} />
      ) : (
        <ul className={`${CARD} divide-y divide-line overflow-hidden`}>
          {list.map((item) => {
            const { title, body } = textOf(item.data, p, t, locale);
            const Icon = iconOf(item.data);
            return (
              <li key={item.id} className="group relative flex items-start gap-3.5 p-4 pe-2 hover:bg-surface-muted sm:px-5">
                <span className={`mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full ${item.read ? "bg-surface-muted text-foreground-muted" : "bg-highlight text-mark"}`}>
                  <Icon size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <button type="button" onClick={() => open(item)} className={`block text-start text-[15px] leading-snug text-heading after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-mark ${item.read ? "font-medium" : "font-semibold"}`}>
                    {title}
                    {!item.read && <span className="sr-only"> ({p("inbox.unread")})</span>}
                  </button>
                  <span className="mt-0.5 block text-[14px] leading-relaxed text-foreground-muted">{body}</span>
                  <time dateTime={item.createdAt} className="mt-1 block text-[12.5px] text-foreground-muted">
                    {whenOf(item.createdAt, locale, p)}
                  </time>
                </span>
                {!item.read && <span aria-hidden="true" className="mt-2 size-2.5 shrink-0 rounded-full bg-brand" />}
                <button
                  type="button"
                  aria-label={`${p("inbox.delete")}: ${title}`}
                  title={p("inbox.delete")}
                  onClick={() => change((now) => counted(now.notifications.filter((one) => one.id !== item.id)), { path: `notifications/${item.id}`, method: "DELETE" })}
                  className="relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full text-foreground-muted hover:bg-surface hover:text-heading">
                  <CloseIcon size={16} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <Dialog
        open={asking}
        title={p("inbox.clearTitle")}
        onClose={() => setAsking(false)}
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={() => setAsking(false)} className={SECONDARY}>
              {p("inbox.cancel")}
            </button>
            <button
              type="button"
              onClick={() => {
                setAsking(false);
                change(() => ({ notifications: [], unread: 0 }), { path: "notifications", method: "DELETE" });
              }}
              className={`${SECONDARY} text-danger`}>
              {p("inbox.clearConfirm")}
            </button>
          </div>
        }>
        <p className="text-[15px] leading-relaxed text-foreground">{p("inbox.clearBody")}</p>
      </Dialog>
    </AccountFrame>
  );
}

/** Written now, in the page's language, from what was sent (src/app/notifications.tsx in the app). */
function textOf(data: InboxNotificationData, p: T, t: T, locale: Locale): { title: string; body: string } {
  const n = (key: string, values?: Record<string, string | number>) => p(`notifications.${key}`, values);
  switch (data.kind) {
    case "routine_reminder":
      return { title: n(data.slot === "morning" ? "morningTitle" : "eveningTitle"), body: n("body", { product: data.productName }) };
    case "simulation_failed":
      return { title: n("simulationFailedTitle"), body: n("simulationFailedBody") };
    case "shop_order":
      return { title: n("shopOrderTitle", { number: data.orderNumber }), body: n("shopOrderBody", { total: formatMad(data.total, locale) }) };
    case "shop_order_closed":
      return { title: n(`shopOrderClosedTitle.${data.update}`, { number: data.orderNumber }), body: n(`shopOrderClosedBody.${data.update}`) };
    case "shop_status":
      return { title: n(`shopStatusTitle.${data.status}`), body: n(`shopStatusBody.${data.status}`) };
    case "shop_team":
      return data.event === "joined"
        ? { title: n("teamJoinedTitle"), body: n("teamJoinedBody", { name: data.memberName ?? "", shop: data.shopName }).trim() }
        : { title: n("teamRemovedTitle"), body: n("teamRemovedBody", { shop: data.shopName }) };
    case "chat":
      return { title: n("chatTitle"), body: n("chatBody", { name: data.name ?? n("chatBuyer") }) };
    case "product_correction":
      return data.status === "applied"
        ? { title: n("correctionAppliedTitle"), body: n("correctionAppliedBody", { product: data.productName }) }
        : { title: n("correctionDismissedTitle"), body: data.note ? n("correctionDismissedNote", { product: data.productName, note: data.note }) : n("correctionDismissedBody", { product: data.productName }) };
    case "product_review":
      return { title: n(`productReviewTitle.${data.status}`), body: n(`productReviewBody.${data.status}`, { product: data.productName }) };
    case "shop_verification": {
      const key = data.status === "approved" ? "Approved" : "Rejected";
      return { title: n(`verification${key}Title`), body: n(`verification${key}Body`) };
    }
    case "order_update":
      return { title: n(`orderUpdateTitle.${data.update}`, { number: data.orderNumber }), body: n(`orderUpdateBody.${data.update}`, { shop: data.shopName, total: formatMad(data.total, locale) }) };
    default:
      return { title: n("simulationReadyTitle"), body: data.productName ? n("simulationReadyBody", { product: data.productName }) : n("simulationReadyBodyGeneric") };
  }
}

/** Where each one leads on the website. */
function placeOf(data: InboxNotificationData): string | null {
  switch (data.kind) {
    case "routine_reminder":
      return "/account/routine";
    case "shop_order":
    case "shop_order_closed":
      return `/seller/orders?order=${data.orderNumber}`;
    case "order_update":
      return `/orders/${data.orderNumber}`;
    case "chat":
      return `${data.side === "buyer" ? "/account" : "/seller"}/messages?with=${encodeURIComponent(data.chat)}`;
    case "shop_verification":
    case "shop_status":
      return "/seller/shop";
    case "product_correction":
    case "product_review":
      return "/seller/products";
    case "shop_team":
      return data.event === "joined" ? "/seller/shop" : null;
    default:
      return `/simulate/${data.simulationId}`;
  }
}

function iconOf(data: InboxNotificationData) {
  switch (data.kind) {
    case "routine_reminder":
      return CalendarIcon;
    case "chat":
      return ChatIcon;
    case "order_update":
      return data.update.startsWith("return") ? ReturnIcon : data.update === "shipped" ? TruckIcon : BoxIcon;
    case "shop_order":
    case "shop_order_closed":
      return BoxIcon;
    case "shop_status":
    case "shop_team":
    case "shop_verification":
      return StoreIcon;
    case "product_correction":
    case "product_review":
      return InfoIcon;
    default:
      return SparklesIcon;
  }
}

function whenOf(iso: string, locale: Locale, p: T) {
  const language = locale === "ar" ? "ar-u-nu-latn" : locale;
  const date = new Date(iso);
  const time = date.toLocaleTimeString(language, { hour: "numeric", minute: "2-digit" });
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return `${p("inbox.today")} · ${time}`;
  if (date.toDateString() === yesterday.toDateString()) return `${p("inbox.yesterday")} · ${time}`;
  return `${date.toLocaleDateString(language, { day: "numeric", month: "short" })} · ${time}`;
}
