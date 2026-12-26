import { useCallback } from "react";
import { useTranslation } from "react-i18next";

import type { SkinConcern } from "@/lib/skin-concerns";
import { type ChatAnswer, type ChatBrings, type ChatSummary, formatMad, isMarketLocale, type MarketLocale, pickLocalized } from "@/shared/marketplace";

// What a chat's cards say, in the reader's own language, whichever language the other side uses.

export function useMarketLocale(): MarketLocale {
  const { i18n } = useTranslation();
  return isMarketLocale(i18n.language) ? i18n.language : "en";
}

export function useConcernWord() {
  const { t } = useTranslation();
  return useCallback((id: string) => t(`skinConcerns.${id as SkinConcern}`), [t]);
}

/** A true answer as a title and a line. */
export function useAnswerWords() {
  const { t } = useTranslation();
  const locale = useMarketLocale();
  return useCallback(
    (answer: ChatAnswer): { title: string; body: string } => {
      if (answer.to === "available") {
        return answer.inStock
          ? { title: t("market.chat.answer.inStock"), body: `${formatMad(answer.price, locale)} · ${answer.product}` }
          : { title: t("market.chat.answer.outOfStock"), body: answer.product };
      }
      if (answer.to === "returns") return { title: t("market.chat.answer.returns"), body: t("market.chat.answer.returnsBody", { days: answer.days }) };
      if (answer.to === "whereOrder") return { title: t("market.chat.answer.order", { number: answer.number }), body: t(`market.orders.status.${answer.status}`) };
      const city = pickLocalized(answer.city, locale);
      if (!answer.delivers) return { title: t("market.chat.answer.noDelivery", { city }), body: "" };
      const days = answer.days ? (answer.days <= 1 ? t("market.shopPage.etaOneShort") : t("market.shopPage.etaManyShort", { count: answer.days })) : null;
      const fee =
        answer.fee === 0
          ? t("market.chat.answer.free")
          : answer.freeOver
            ? t("market.chat.answer.freeOver", { fee: formatMad(answer.fee, locale), amount: formatMad(answer.freeOver, locale) })
            : formatMad(answer.fee, locale);
      return { title: t("market.chat.answer.delivery", { city }), body: [days, fee].filter(Boolean).join(" · ") };
    },
    [t, locale],
  );
}

export const BRINGS_ICONS = {
  product: { ios: "bag", android: "shopping_bag" },
  order: { ios: "shippingbox", android: "package_2" },
  simulate: { ios: "sparkles", android: "auto_awesome" },
  wish: { ios: "magnifyingglass", android: "search" },
  photo: { ios: "photo", android: "image" },
  file: { ios: "doc.text", android: "description" },
} as const satisfies Record<ChatBrings, unknown>;

/** A chat's last message in one line: its words, or what it brings. */
export function useLastLine() {
  const { t } = useTranslation();
  return ({ last }: ChatSummary) => (last.removed ? t("market.chat.removed") : last.text || (last.brings ? t(`notifications.chatBrings.${last.brings}`) : ""));
}
