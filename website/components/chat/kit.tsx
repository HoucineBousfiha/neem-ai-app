"use client";

import type { ChatAnswer, ChatProduct, ChatSide, ChatSummary } from "@neem/marketplace";
import { formatMad, pickLocalized } from "@neem/marketplace";
import { createContext, useContext, useMemo } from "react";

import type { ReportTarget } from "@/components/market/report";
import type { ChatStrings } from "@/lib/chat/strings";
import type { ChatTell } from "@/lib/chat/store";
import type { Locale } from "@/lib/i18n";
import { isolate, type T } from "@/lib/market/t";
import { translate } from "@/lib/seller/translate";

/** What the chat needs from the page around it: a buyer's account or a shop's area. */
export type ChatPlace = {
  side: ChatSide;
  /** A shop's own slug; a buyer's is the open chat's. */
  shop: string | null;
  locale: Locale;
  strings: ChatStrings;
  city: string | null;
  href: (path: string) => string;
  notify: ChatTell["notify"];
  report: (target: ReportTarget) => void;
  /** A buyer's two ways on from a product. */
  buy?: (product: ChatProduct, shop: string) => void;
  tryOn?: (product: ChatProduct) => void;
};
type Kit = Omit<ChatPlace, "strings"> & { t: T; web: (key: keyof ChatStrings["web"]) => string; concern: (id: string) => string; brings: ChatStrings["brings"]; days: ChatStrings["days"]; concerns: [string, string][] };

const KitContext = createContext<Kit | null>(null);

export function useChatKit() {
  const kit = useContext(KitContext);
  if (!kit) throw new Error("useChatKit outside ChatKit");
  return kit;
}

/** A shop's or a person's name keeps its own direction inside a line of another language. */
export const chatWords =
  (strings: ChatStrings): T =>
  (path, values) =>
    translate(strings, path, values && Object.fromEntries(Object.entries(values).map(([name, value]) => [name, typeof value === "string" ? isolate(value) : value])));

export function ChatKit({ strings, children, ...place }: ChatPlace & { children: React.ReactNode }) {
  const { side, shop, locale, city, href, notify, report, buy, tryOn } = place;
  const kit = useMemo<Kit>(
    () => ({
      side,
      shop,
      locale,
      city,
      href,
      notify,
      report,
      buy,
      tryOn,
      t: chatWords(strings),
      web: (key) => strings.web[key],
      concern: (id) => strings.concerns[id] ?? id,
      // The same nine as in the app; the other two come from a skin scan.
      concerns: Object.entries(strings.concerns).filter(([id]) => id !== "flaking" && id !== "dullness"),
      brings: strings.brings,
      days: strings.days,
    }),
    [side, shop, locale, city, href, notify, report, buy, tryOn, strings],
  );
  return <KitContext.Provider value={kit}>{children}</KitContext.Provider>;
}

/** A true answer as a title and a line, in the reader's own language. */
export function useAnswerWords() {
  const { t, locale } = useChatKit();
  return (answer: ChatAnswer): { title: string; body: string } => {
    if (answer.to === "available")
      return answer.inStock ? { title: t("market.chat.answer.inStock"), body: `${formatMad(answer.price, locale)} · ${isolate(answer.product)}` } : { title: t("market.chat.answer.outOfStock"), body: answer.product };
    if (answer.to === "returns") return { title: t("market.chat.answer.returns"), body: t("market.chat.answer.returnsBody", { days: answer.days }) };
    if (answer.to === "whereOrder") return { title: t("market.chat.answer.order", { number: answer.number }), body: t(`market.orders.status.${answer.status}`) };
    const city = pickLocalized(answer.city, locale);
    if (!answer.delivers) return { title: t("market.chat.answer.noDelivery", { city }), body: "" };
    const days = answer.days ? (answer.days <= 1 ? t("market.shopPage.etaOneShort") : t("market.shopPage.etaManyShort", { count: answer.days })) : null;
    const fee = answer.fee === 0 ? t("market.chat.answer.free") : answer.freeOver ? t("market.chat.answer.freeOver", { fee: formatMad(answer.fee, locale), amount: formatMad(answer.freeOver, locale) }) : formatMad(answer.fee, locale);
    return { title: t("market.chat.answer.delivery", { city }), body: [days, fee].filter(Boolean).join(" · ") };
  };
}

/** A chat's last message in one line: its words, or what it brings. */
export function useLastLine() {
  const { t, brings } = useChatKit();
  return ({ last }: ChatSummary) => (last.removed ? t("market.chat.removed") : last.text || (last.brings ? brings[last.brings] : ""));
}

const tag = (locale: Locale) => (locale === "ar" ? "ar-u-nu-latn" : locale === "fr" ? "fr-FR" : "en-GB");
const day = (date: Date) => date.toDateString();
export const sameDay = (a: string, b: string) => day(new Date(a)) === day(new Date(b));

/** "9:41", "Today", "Yesterday" or "12 Oct" (with the year once it is another). */
export function useChatTimes() {
  const { locale, days } = useChatKit();
  return {
    time: (iso: string) => new Date(iso).toLocaleTimeString(tag(locale), { hour: "numeric", minute: "2-digit" }),
    day: (iso: string) => {
      const date = new Date(iso);
      const now = new Date();
      if (day(date) === day(now)) return days.today;
      if (day(date) === day(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return days.yesterday;
      return date.toLocaleDateString(tag(locale), { day: "numeric", month: "short", ...(date.getFullYear() !== now.getFullYear() && { year: "numeric" as const }) });
    },
  };
}
