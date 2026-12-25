import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { RatingSummary, ReviewItem } from "@/components/market/reviews";
import { Subpage } from "@/components/menu/subpage";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { alerts } from "@/lib/alerts";
import { useApi } from "@/lib/api";
import { type ProductReview, type ProductReviews, reviewsPath, useProductReviews } from "@/lib/marketplace/reviews";

/** Every review of a product, newest first, ten at a time. */
export default function ProductReviewsScreen() {
  const { t } = useTranslation();
  const { slug } = useLocalSearchParams<{ slug?: string }>();
  const { state, refresh } = useProductReviews(slug);

  return (
    <Subpage title={t("market.reviews.allTitle")} backLabel={t("market.product.back")} onRefresh={refresh}>
      {state.status === "ready" ? (
        <ReviewList key={state.data.reviews[0]?.id ?? "none"} slug={slug ?? ""} first={state.data} />
      ) : state.status === "loading" ? (
        <SkeletonGroup label={t("market.orders.loading")} className="mt-6 gap-3">
          <Skeleton height={130} radius={24} />
          <Skeleton height={300} radius={24} />
        </SkeletonGroup>
      ) : (
        <View className="mt-6">
          <ErrorState reason={state.notFound ? "notFound" : "auto"} body={t("market.reviews.loadFailed")} onRetry={state.notFound ? undefined : state.retry} />
        </View>
      )}
    </Subpage>
  );
}

function ReviewList({ slug, first }: { slug: string; first: ProductReviews }) {
  const { t } = useTranslation();
  const api = useApi();
  const [more, setMore] = useState<ProductReview[]>([]);
  const [next, setNext] = useState(first.next);
  const [loading, setLoading] = useState(false);
  const reviews = [...first.reviews, ...more];

  // "Show more" gives way at once to the next reviews' outline (rule 6: no wait on the button).
  const loadMore = async () => {
    if (!next || loading) return;
    setLoading(true);
    try {
      const page = (await (await api(reviewsPath(slug, next))).json()) as ProductReviews;
      setMore((current) => [...current, ...page.reviews.filter((review) => !current.some((seen) => seen.id === review.id))]);
      setNext(page.next);
    } catch {
      alerts.error({ id: `reviews:${slug}`, title: t("market.reviews.loadFailed"), action: { label: t("alerts.retry"), onPress: () => void loadMore() } });
    } finally {
      setLoading(false);
    }
  };

  if (first.count === 0) {
    return (
      <Text maxFontSizeMultiplier={1.3} className="mt-6 px-1 text-left font-sans text-[15px] leading-[22px] text-foreground-muted">
        {t("market.reviews.none")}
      </Text>
    );
  }
  return (
    <>
      <GlassSurface radius={16} className="mt-6 p-4">
        <RatingSummary reviews={first} />
      </GlassSurface>
      <GlassSurface radius={16} className="mt-4 p-4">
        {reviews.map((review, index) => (
          <ReviewItem key={review.id} review={review} divider={index > 0} />
        ))}
      </GlassSurface>
      {loading ? (
        <SkeletonGroup label={t("market.orders.loading")} className="mt-4 gap-3">
          <Skeleton height={96} radius={20} />
          <Skeleton height={96} radius={20} />
        </SkeletonGroup>
      ) : (
        next && (
          <Pressable accessibilityRole="button" onPress={() => void loadMore()} className={`mt-4 h-11 items-center justify-center rounded-full ${GLASS_LITE}`}>
            {({ pressed }) => (
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[14px] text-heading" style={{ opacity: pressed ? 0.6 : 1 }}>
                {t("market.reviews.more")}
              </Text>
            )}
          </Pressable>
        )
      )}
    </>
  );
}
