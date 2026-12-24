import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Image } from "@/components/app-image";
import { GLASS_LITE } from "@/components/glass/glass-surface";
import { categoryIcon } from "@/components/market/category-icon";
import { FieldError } from "@/components/market/listing-parts";
import { StarPicker } from "@/components/market/stars";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { alerts } from "@/lib/alerts";
import { useApi } from "@/lib/api";
import { imageKitUrl } from "@/lib/imagekit";
import { type OrderDetail, type OrderReview, saveReviewSoon, useOrder } from "@/lib/marketplace/orders";
import { isMarketLocale, REVIEW_TEXT_MAX } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

const THUMB = 48;

/**
 * Reviewing a delivered order, a sheet from the order page: stars and optional words for each
 * product, then stars for the shop. Sending closes the sheet at once; the order page shows the
 * review and an alert says how it went. Opened again, it edits the review.
 */
export default function ReviewOrder() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { ref } = useLocalSearchParams<{ ref?: string }>();
  const { state } = useOrder(ref);

  return (
    <ScrollView className="flex-1 bg-canvas" keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingTop: 28, paddingBottom: insets.bottom + 24 }}>
      {state.status === "ready" ? (
        <ReviewForm order={state.data} />
      ) : (
        <SkeletonGroup label={t("market.orders.loading")} className="gap-3">
          <Skeleton height={30} width="60%" />
          <Skeleton height={110} radius={22} className="mt-4" />
          <Skeleton height={110} radius={22} />
        </SkeletonGroup>
      )}
    </ScrollView>
  );
}

function ReviewForm({ order }: { order: OrderDetail }) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const api = useApi();
  const items = order.items.filter((item) => item.reviewable);
  const editing = order.shopRating !== null;
  const [shopRating, setShopRating] = useState(order.shopRating ?? 0);
  const [ratings, setRatings] = useState<Record<string, number>>(() => Object.fromEntries(items.map((item) => [item.id, item.review?.rating ?? 0])));
  const [texts, setTexts] = useState<Record<string, string>>(() => Object.fromEntries(items.map((item) => [item.id, item.review?.text ?? ""])));
  const [tried, setTried] = useState(false);
  const missingItems = items.some((item) => !ratings[item.id]);
  const missingShop = shopRating === 0;

  const send = () => {
    setTried(true);
    if (missingItems || missingShop) return;
    const review: OrderReview = {
      shopRating,
      items: items.map((item) => ({ id: item.id, rating: ratings[item.id]!, text: texts[item.id]?.trim() || null })),
    };
    router.back();
    const locale = isMarketLocale(i18n.language) ? i18n.language : "en";
    const id = `review:${order.number}`;
    const submit = () => {
      alerts.success({ id, title: editing ? t("market.reviews.updated") : t("market.reviews.thanks") });
      saveReviewSoon(api, order, review, locale, (closed) =>
        alerts.error({
          id,
          title: t("market.reviews.failedTitle"),
          message: closed ? t("market.reviews.closed") : t("market.reviews.failed"),
          action: closed ? undefined : { label: t("alerts.retry"), onPress: submit },
        }),
      );
    };
    submit();
  };

  return (
    <>
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-display text-[26px] leading-[32px] text-heading">
        {editing ? t("market.reviews.editTitle") : t("market.reviews.title")}
      </Text>
      <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
        {t("market.reviews.hint")}
      </Text>

      <View className="mt-5 gap-3">
        {items.map((item) => (
          <View key={item.id} className={`rounded-[22px] p-4 ${GLASS_LITE}`}>
            <View className="flex-row items-center gap-3">
              <View
                className="items-center justify-center overflow-hidden rounded-[12px]"
                style={{
                  width: THUMB,
                  height: THUMB,
                  experimental_backgroundImage: `radial-gradient(ellipse 80% 70% at 50% 35%, ${colors.stage} 0%, ${colors.stageDeep} 100%)`,
                }}
              >
                {item.imagePath ? (
                  <Image source={{ uri: imageKitUrl(item.imagePath, { width: THUMB * 3 }) }} style={{ width: THUMB, height: THUMB }} contentFit="contain" accessible={false} />
                ) : (
                  <SymbolView name={categoryIcon(item.icon)} size={20} weight="light" tintColor={colors.mark} />
                )}
              </View>
              <View className="flex-1">
                <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] leading-[20px] text-heading">
                  {item.name}
                </Text>
                <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted">
                  {item.brand} · {item.variant}
                </Text>
              </View>
            </View>
            <View className="mt-2 items-start">
              <StarPicker
                value={ratings[item.id] ?? 0}
                onChange={(rating) => setRatings((current) => ({ ...current, [item.id]: rating }))}
                label={t("market.reviews.rateProduct", { product: item.name })}
              />
            </View>
            {(ratings[item.id] ?? 0) > 0 && (
              <TextInput
                value={texts[item.id] ?? ""}
                onChangeText={(text) => setTexts((current) => ({ ...current, [item.id]: text }))}
                placeholder={t("market.reviews.textPlaceholder")}
                placeholderTextColor={colors.foregroundMuted}
                accessibilityLabel={t("market.reviews.textLabel", { product: item.name })}
                maxLength={REVIEW_TEXT_MAX}
                multiline
                textAlignVertical="top"
                className="mt-2 min-h-[84px] rounded-[16px] px-3.5 py-3 text-left font-sans text-[15px] leading-[21px] text-heading"
                style={{ borderWidth: StyleSheet.hairlineWidth, borderColor: colors.searchFieldEdge }}
              />
            )}
          </View>
        ))}
      </View>
      {tried && missingItems && <FieldError text={t("market.reviews.rateEachProduct")} />}

      <View className={`mt-3 rounded-[22px] p-4 ${GLASS_LITE}`}>
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] text-heading">
          {t("market.reviews.shopTitle", { shop: order.shop.name })}
        </Text>
        <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
          {t("market.reviews.shopHint")}
        </Text>
        <View className="mt-1 items-start">
          <StarPicker value={shopRating} onChange={setShopRating} label={t("market.reviews.rateShop", { shop: order.shop.name })} />
        </View>
      </View>
      {tried && missingShop && <FieldError text={t("market.reviews.rateShopMissing")} />}

      <View className="mt-7">
        <PrimaryButton label={editing ? t("market.reviews.save") : t("market.reviews.send")} icon={{ ios: "paperplane.fill", android: "send" }} onPress={send} />
      </View>
    </>
  );
}
