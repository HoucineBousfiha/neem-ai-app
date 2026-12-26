"use client";

import { BellIcon, BoxIcon, CalendarIcon, ChatIcon, ClockIcon, GearIcon, LoveIcon, SparklesIcon, StoreIcon, UserIcon } from "@/components/icons";
import { useChats } from "@/lib/chat/store";
import { useResource } from "@/lib/market/resource";

import { useMarket } from "../context";

type Inbox = { unread: number };
export type ShopState = { shop: { name: string; status: "draft" | "pending" | "approved" | "rejected" | "suspended" } | null };

/** Everything of the person's, in the app's words and order: the account's menu and the side menu share it. */
export function usePlaces() {
  const { t } = useMarket();
  const inbox = useResource<Inbox>("notifications");
  const mine = useResource<ShopState>("my-shop");
  const { unread } = useChats("buyer");
  const shop = mine.data?.shop ?? null;
  return [
    { path: "/account", label: t("profile.title"), Icon: UserIcon, count: 0 },
    { path: "/orders", label: t("profile.myOrders"), Icon: BoxIcon, count: 0 },
    { path: "/account/messages", label: t("chat.title"), Icon: ChatIcon, count: unread },
    { path: "/account/favorites", label: t("favorites.title"), Icon: LoveIcon, count: 0 },
    { path: "/account/history", label: t("history.title"), Icon: ClockIcon, count: 0 },
    { path: "/account/notifications", label: t("home.notifications"), Icon: BellIcon, count: inbox.data?.unread ?? 0 },
    { path: "/simulate", label: t("simulate.historyTitle"), Icon: SparklesIcon, count: 0 },
    { path: "/account/routine", label: t("profile.routine"), Icon: CalendarIcon, count: 0 },
    { path: "/seller", label: shop?.name ?? t("myShop.open"), Icon: StoreIcon, count: 0 },
    { path: "/account/settings", label: t("settings.title"), Icon: GearIcon, count: 0 },
  ];
}
