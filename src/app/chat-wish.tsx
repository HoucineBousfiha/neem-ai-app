import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useConcernWord, useMarketLocale } from "@/components/chat/chat-words";
import { FilterChip } from "@/components/market/filter-chip";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { chatWishRequest } from "@/lib/marketplace/chat-pick";
import { SKIN_CONCERNS } from "@/lib/skin-concerns";
import { formatMad, MAX_WISH_CONCERNS, WISH_BUDGETS } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

/** "Help me choose" (PLAN.md 7.12): what the skin needs and a budget, sent to the shop as one card. */
export default function ChatWishSheet() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const locale = useMarketLocale();
  const concern = useConcernWord();
  const [send] = useState(chatWishRequest);
  const [concerns, setConcerns] = useState<string[]>([]);
  const [budget, setBudget] = useState<number | null>(null);
  const toggle = (id: string) => setConcerns((now) => (now.includes(id) ? now.filter((one) => one !== id) : [...now, id].slice(-MAX_WISH_CONCERNS)));
  const label = "mb-2.5 mt-5 text-left font-sans-semibold text-[15px] text-heading";
  return (
    <View className="px-5 pt-7" style={{ backgroundColor: colors.marketCard, paddingBottom: Platform.OS === "ios" ? 4 : insets.bottom + 8 }}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[20px] leading-[26px] text-heading">
        {t("market.chat.wish.title")}
      </Text>
      <Text maxFontSizeMultiplier={1.2} className="mt-1 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
        {t("market.chat.wish.body")}
      </Text>
      <Text maxFontSizeMultiplier={1.2} className={label}>
        {t("market.chat.wish.concerns", { count: MAX_WISH_CONCERNS })}
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {SKIN_CONCERNS.map((id) => (
          <FilterChip key={id} multi label={concern(id)} active={concerns.includes(id)} onPress={() => toggle(id)} />
        ))}
      </View>
      <Text maxFontSizeMultiplier={1.2} className={label}>
        {t("market.chat.wish.budget")}
      </Text>
      <View accessibilityRole="radiogroup" className="flex-row flex-wrap gap-2">
        <FilterChip label={t("market.chat.wish.anyBudget")} active={budget === null} onPress={() => setBudget(null)} />
        {WISH_BUDGETS.map((amount) => (
          <FilterChip key={amount} label={t("market.chat.wish.upTo", { amount: formatMad(amount, locale) })} active={budget === amount} onPress={() => setBudget(amount)} />
        ))}
      </View>
      <View className="mt-6">
        <PrimaryButton
          label={t("market.chat.wish.send")}
          disabled={concerns.length === 0}
          onPress={() => {
            router.back();
            send?.({ concerns, budget });
          }}
        />
      </View>
    </View>
  );
}
