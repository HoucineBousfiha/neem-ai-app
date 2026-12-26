import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Price } from "@/components/chat/chat-cards";
import { GLASS_LITE } from "@/components/glass/glass-surface";
import { ProductThumb } from "@/components/market/listing-parts";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { TextInput } from "@/components/text-input";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { selectionHaptic } from "@/lib/haptics";
import { useCatalog } from "@/lib/marketplace/catalog";
import { chatProductRequest, shopProductsPath } from "@/lib/marketplace/chat-pick";
import type { ListingCard } from "@/lib/server/marketplace/catalog";
import type { MarketplaceSearchResponse } from "@/lib/server/routes/marketplace/search";
import { chatProductOf } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

const TYPING_DELAY_MS = 250;

/**
 * A product for the conversation (PLAN.md 7.12), from the shop's own: the shop shows it, or invites
 * the buyer to try it on their skin; the buyer asks about it.
 */
export default function ChatProductSheet() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const [request] = useState(chatProductRequest);
  const [query, setQuery] = useState("");
  const [words, setWords] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setWords(query), query ? TYPING_DELAY_MS : 0);
    return () => clearTimeout(timer);
  }, [query]);

  const { tryOn = false, wish = null, side } = request ?? {};
  // Words widen a wish: the shop may know better.
  const { state } = useCatalog<MarketplaceSearchResponse>(request?.shop ? shopProductsPath(request.shop, { words, tryOn, wish: words ? null : wish }) : null);
  const [last, setLast] = useState<ListingCard[] | null>(null);
  if (state.status === "ready" && state.data.cards !== last) setLast(state.data.cards);

  const pick = (card: ListingCard, simulate: boolean) => {
    selectionHaptic();
    router.back();
    request?.onPick(chatProductOf(card), simulate);
  };

  return (
    <ScrollView className="flex-1 bg-canvas" stickyHeaderIndices={[0]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
      <View className="bg-canvas px-5 pb-3 pt-7">
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[20px] leading-[26px] text-heading">
          {t(side === "buyer" ? "market.chat.pick.buyerTitle" : tryOn ? "market.chat.pick.tryTitle" : "market.chat.pick.shopTitle")}
        </Text>
        {wish && !words && (
          <Text maxFontSizeMultiplier={1.2} className="mt-1 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
            {t("market.chat.pick.forWish")}
          </Text>
        )}
        <View className={`mt-4 h-12 flex-row items-center gap-2.5 rounded-full px-4 ${GLASS_LITE}`}>
          <SymbolView name={{ ios: "magnifyingglass", android: "search" }} size={16} weight="semibold" tintColor={colors.foregroundMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t("market.chat.pick.search")}
            placeholderTextColor={colors.foregroundMuted}
            accessibilityLabel={t("market.chat.pick.search")}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            clearButtonMode="while-editing"
            maxFontSizeMultiplier={1.2}
            className="h-full flex-1 text-left font-sans text-[16px] text-foreground"
          />
        </View>
      </View>

      <View className="px-5">
        {last ? (
          last.length === 0 ? (
            <View className="gap-1 py-6">
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
                {t("market.chat.pick.empty")}
              </Text>
              <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[15px] leading-[21px] text-foreground-muted">
                {t(tryOn && !words ? "market.chat.pick.emptyTry" : "market.chat.pick.emptyBody")}
              </Text>
            </View>
          ) : (
            last.map((card, index) => (
              <View key={card.slug}>
                {index > 0 && <View className="bg-border" style={{ height: StyleSheet.hairlineWidth }} />}
                <Pressable accessibilityRole="button" onPress={() => pick(card, tryOn)} className="flex-row items-center gap-3 py-3 active:opacity-60">
                  <ProductThumb imagePath={card.imagePath} icon={card.icon} size={64} />
                  <View className="flex-1 gap-0.5">
                    <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[15px] leading-[20px] text-foreground">
                      {`${card.brand} ${card.name}`}
                    </Text>
                    <Price price={card.price} compareAt={card.compareAtPrice} />
                    {side === "shop" && !tryOn && card.simulatable && (
                      <Pressable accessibilityRole="button" hitSlop={8} onPress={() => pick(card, true)} className="self-start py-0.5 active:opacity-60">
                        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[13px] text-mark">
                          {t("market.chat.pick.invite")}
                        </Text>
                      </Pressable>
                    )}
                  </View>
                  {side === "shop" && (
                    <View className={`h-10 justify-center rounded-full px-4 ${GLASS_LITE}`}>
                      <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] text-heading">
                        {t("market.chat.pick.send")}
                      </Text>
                    </View>
                  )}
                </Pressable>
              </View>
            ))
          )
        ) : state.status === "error" ? (
          <View className="items-start gap-3 pt-3">
            <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[15px] text-foreground-muted">
              {t("market.chat.pick.loadFailed")}
            </Text>
            <PrimaryButton compact label={t("simulationFlow.tryAgain")} onPress={state.retry} />
          </View>
        ) : (
          <SkeletonGroup label={t("simulationFlow.loading")} className="gap-5 pt-3">
            {[0, 1, 2, 3, 4].map((row) => (
              <View key={row} className="flex-row items-center gap-3">
                <Skeleton width={64} height={64} radius={16} />
                <View className="flex-1 gap-2">
                  <Skeleton width="80%" height={15} />
                  <Skeleton width="35%" height={15} />
                </View>
              </View>
            ))}
          </SkeletonGroup>
        )}
      </View>
    </ScrollView>
  );
}
