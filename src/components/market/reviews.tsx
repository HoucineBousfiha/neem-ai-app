import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, StyleSheet, Text, View } from "react-native";

import { formatOrderDate } from "@/lib/marketplace/orders";
import type { ProductReview, ProductReviews } from "@/lib/marketplace/reviews";
import { openReport, useReportedReview } from "@/lib/report";
import { formatRating, isMarketLocale, starsOf } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

import { Stars } from "./stars";

/** The rating at a glance: the average, its stars, how many, and how the stars spread (5 to 1). */
export function RatingSummary({ reviews }: { reviews: ProductReviews }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  if (reviews.ratingAvg === null) return null;
  const rating = formatRating(reviews.ratingAvg);
  const most = Math.max(...reviews.distribution, 1);
  return (
    <View className="flex-row items-center gap-5">
      <View accessible accessibilityLabel={t("market.reviews.summaryLabel", { rating, count: reviews.count })} className="items-center">
        <Text maxFontSizeMultiplier={1.1} className="text-left font-sans-semibold text-[24px] leading-[31px] text-heading">
          {rating}
        </Text>
        <Stars value={starsOf(reviews.ratingAvg)} size={13} />
        <Text maxFontSizeMultiplier={1.2} className="text-left mt-1 font-sans text-[12px] text-foreground-muted">
          {t("market.reviews.count", { count: reviews.count })}
        </Text>
      </View>
      <View className="flex-1 gap-1.5">
        {reviews.distribution.map((count, index) => {
          const stars = 5 - index;
          return (
            <View key={stars} accessible accessibilityLabel={t("market.reviews.barLabel", { stars, count })} className="flex-row items-center gap-2">
              <Text maxFontSizeMultiplier={1.1} className="w-3 text-center font-sans-medium text-[12px] text-foreground-muted">
                {stars}
              </Text>
              <View className="h-[6px] flex-1 overflow-hidden rounded-full" style={{ backgroundColor: colors.searchFieldEdge }}>
                <View className="h-full rounded-full" style={{ width: `${(count / most) * 100}%`, backgroundColor: colors.plusHoney }} />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/**
 * One review: stars, who and when, their words, and what they bought where (a verified purchase).
 * Anyone can report it; one this person reported stays folded, and opens again if they ask.
 */
export function ReviewItem({ review, divider }: { review: ProductReview; divider: boolean }) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const locale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const reported = useReportedReview(review.id);
  const [opened, setOpened] = useState(false);
  const line = divider && <View className="my-4" style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.searchFieldEdge }} />;
  if (reported && !opened)
    return (
      <View>
        {line}
        <View className="flex-row items-center justify-between gap-3">
          <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans text-[14px] text-foreground-muted">
            {t("report.reviewReported")}
          </Text>
          <Pressable accessibilityRole="button" hitSlop={12} onPress={() => setOpened(true)}>
            <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-semibold text-[14px] text-mark">
              {t("report.showReview")}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  return (
    <View>
      {line}
      <View className="flex-row items-center justify-between gap-3">
        <Stars value={review.rating} size={13} label={t("market.reviews.starsOf", { count: review.rating })} />
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[12px] text-foreground-muted">
          {formatOrderDate(review.createdAt, locale)}
        </Text>
      </View>
      <Text maxFontSizeMultiplier={1.2} className="mt-1.5 text-left font-sans-semibold text-[15px] text-heading">
        {review.author}
      </Text>
      {review.text && (
        // In the language it was written in, starting where that language starts ("left" is the
        // layout's start: React Native swaps left and right in RTL).
        <Text
          maxFontSizeMultiplier={1.3}
          className="text-left mt-1 font-sans text-[15px] leading-[22px] text-foreground"
          style={{ writingDirection: review.locale === "ar" ? "rtl" : "ltr", textAlign: (review.locale === "ar") === I18nManager.isRTL ? "left" : "right" }}
        >
          {review.text}
        </Text>
      )}
      <View className="mt-2 flex-row flex-wrap items-center gap-x-2 gap-y-1">
        <View className="flex-row items-center gap-1">
          <SymbolView name={{ ios: "checkmark.seal.fill", android: "verified" }} size={12} tintColor={colors.mark} />
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[12px] text-mark">
            {t("market.reviews.verified")}
          </Text>
        </View>
        {/* A Latin size ("50 ml") comes first: the line keeps the page's direction, and the size is isolated so it stays "50 ml" in Arabic. */}
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.2}
          className="text-left flex-shrink font-sans text-[12px] text-foreground-muted"
          style={{ writingDirection: I18nManager.isRTL ? "rtl" : "ltr" }}
        >
          {t("market.reviews.meta", { variant: `\u2066${review.variant}\u2069`, shop: review.shop })}
        </Text>
      </View>
      {!reported && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("report.titles.review")}
          hitSlop={8}
          className="mt-1 h-8 self-start justify-center"
          onPress={() => openReport({ kind: "review", subject: review.id, label: review.author, content: review.text })}
        >
          <View className="flex-row items-center gap-1.5">
            <SymbolView name={{ ios: "flag", android: "flag" }} size={12} tintColor={colors.foregroundMuted} />
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[12px] text-foreground-muted">
              {t("report.reviewLink")}
            </Text>
          </View>
        </Pressable>
      )}
    </View>
  );
}
