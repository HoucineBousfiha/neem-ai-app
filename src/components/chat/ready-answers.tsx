import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, Text, View } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";
import { ProductThumb } from "@/components/market/listing-parts";
import { useCatalog } from "@/lib/marketplace/catalog";
import { shopProductsPath } from "@/lib/marketplace/chat-pick";
import type { ChatDraft } from "@/lib/marketplace/chats";
import type { MarketplaceSearchResponse } from "@/lib/server/routes/marketplace/search";
import { type ChatAnswer, chatProductOf, type ChatWish, formatMad } from "@/shared/marketplace";

import { useAnswerWords, useMarketLocale } from "./chat-words";

const SHOWN = 8;

/**
 * For a shop, over the field: the true answer to what the buyer just asked, and the shop's own
 * products for what they are looking for, each sent in one tap.
 */
export function ReadyAnswers({ answers, wish, shop, onSend }: { answers: readonly ChatAnswer[]; wish: ChatWish | null; shop: string; onSend: (draft: ChatDraft) => void }) {
  const { t } = useTranslation();
  const words = useAnswerWords();
  const locale = useMarketLocale();
  const { state } = useCatalog<MarketplaceSearchResponse>(wish && shop ? shopProductsPath(shop, { wish }) : null);
  const matches = wish && state.status === "ready" ? state.data.cards.slice(0, SHOWN) : [];
  if (answers.length === 0 && matches.length === 0) return null;
  const send = (
    <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] text-mark">
      {t("market.chat.sendAnswer")}
    </Text>
  );
  return (
    <View className="gap-2 pb-0.5">
      <View>
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] leading-[19px] text-heading">
          {t(answers.length > 0 ? "market.chat.answers" : "market.chat.match")}
        </Text>
        {answers.length > 0 && (
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[12px] leading-[16px] text-foreground-muted">
            {t("market.chat.answersHint")}
          </Text>
        )}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" className="-mx-4" contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
        {answers.map((answer) => {
          const { title, body } = words(answer);
          return (
            <Pressable
              key={answer.to}
              accessibilityRole="button"
              accessibilityLabel={[t("market.chat.sendAnswer"), title, body].filter(Boolean).join(", ")}
              onPress={() => onSend({ text: [title, body].filter(Boolean).join(". "), content: { kind: "answer", answer }, sending: { kind: "answer", to: answer.to } })}
              className="active:opacity-60"
            >
              <GlassSurface radius={16} className="flex-row items-center gap-3 py-2.5 pe-4 ps-3.5">
                <View style={{ maxWidth: 230 }}>
                  <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] leading-[19px] text-heading">
                    {title}
                  </Text>
                  {body ? (
                    <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
                      {body}
                    </Text>
                  ) : null}
                </View>
                {send}
              </GlassSurface>
            </Pressable>
          );
        })}
        {matches.map((card) => (
          <Pressable
            key={card.slug}
            accessibilityRole="button"
            accessibilityLabel={`${t("market.chat.sendAnswer")}, ${card.brand} ${card.name}`}
            onPress={() => onSend({ about: chatProductOf(card), content: { kind: "product", simulate: false }, sending: { kind: "product" } })}
            className="active:opacity-60"
          >
            <GlassSurface radius={16} className="flex-row items-center gap-2.5 py-2 pe-4 ps-2">
              <ProductThumb imagePath={card.imagePath} icon={card.icon} size={40} />
              <View style={{ maxWidth: 170 }}>
                <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[14px] leading-[19px] text-heading">
                  {card.name}
                </Text>
                <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
                  {formatMad(card.price, locale)}
                </Text>
              </View>
              {send}
            </GlassSurface>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
