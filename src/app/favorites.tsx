import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Text, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";

import { GlassSurface } from "@/components/glass/glass-surface";
import { ProductCard, ProductCardSkeleton } from "@/components/market/product-card";
import { Subpage } from "@/components/menu/subpage";
import { SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useAccount } from "@/lib/account";
import { productHref } from "@/lib/marketplace/catalog";
import { useCardCart } from "@/lib/marketplace/cart";
import { useMarketCity } from "@/lib/marketplace/city";
import { useFavoriteCards, useFavorites, useToggleFavorite } from "@/lib/marketplace/favorites";
import { useMarketplaceMeta } from "@/lib/marketplace-meta";
import { useStartSimulation } from "@/lib/start-simulation";
import { isMarketLocale, pickLocalized } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

/** Subpage's side padding, and the gap between the two cards of a row. */
const GUTTER = 24;
const GAP = 12;

/**
 * The signed-in buyer's favorite products (PLAN.md 7.2), newest first, as cards that can be bought
 * in the delivery city. A heart taken off here takes the card away at once.
 */
export default function Favorites() {
  const { t, i18n } = useTranslation();
  const viewport = useWindowDimensions();
  const city = useMarketCity();
  const meta = useMarketplaceMeta();
  const { state: account } = useAccount();
  const { state, refresh } = useFavoriteCards(city, account.status === "ready");
  const favourites = useFavorites();
  const toggleFavourite = useToggleFavorite();
  const cardCart = useCardCart();
  const startSimulation = useStartSimulation();
  const locale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const cityNames = meta.status === "ready" ? meta.meta.cities.find((entry) => entry.id === city)?.names : undefined;
  const cityName = cityNames ? pickLocalized(cityNames, locale) : "";
  const cardWidth = Math.floor((viewport.width - GUTTER * 2 - GAP) / 2);

  // Hearts taken off since the list was read leave at once; added ones come with the next read.
  const cards = state.status === "ready" ? state.data.cards.filter((card) => favourites.has(card.slug)) : [];
  const away = state.status === "ready" ? state.data.slugs.filter((slug) => favourites.has(slug) && !cards.some((card) => card.slug === slug)).length : 0;

  return (
    <Subpage title={t("market.favorites.title")} backLabel={t("market.product.back")} onRefresh={refresh}>
      {state.status === "loading" ? (
        <SkeletonGroup label={t("market.favorites.loading")} className="mt-6 flex-row flex-wrap" style={{ gap: GAP }}>
          {[0, 1, 2, 3].map((index) => (
            <ProductCardSkeleton key={index} width={cardWidth} />
          ))}
        </SkeletonGroup>
      ) : state.status === "error" ? (
        <View className="mt-6">
          <ErrorState body={t("market.favorites.loadFailed")} onRetry={state.retry} />
        </View>
      ) : cards.length === 0 && away === 0 ? (
        <Animated.View entering={FadeIn.duration(220)}>
          <GlassSurface radius={26} className="mt-6 items-center px-6 py-8">
            <EmptyIcon />
            <Text maxFontSizeMultiplier={1.2} className="mt-3 text-center font-display text-[22px] leading-[28px] text-heading">
              {t("market.favorites.emptyTitle")}
            </Text>
            <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
              {t("market.favorites.emptyBody")}
            </Text>
            <View className="mt-5">
              <PrimaryButton compact label={t("market.cart.explore")} onPress={() => router.navigate("/explore")} />
            </View>
          </GlassSurface>
        </Animated.View>
      ) : (
        <View className="mt-6">
          <View className="flex-row flex-wrap" style={{ gap: GAP }}>
            {cards.map((card) => (
              <Animated.View key={card.slug} layout={LinearTransition.duration(240)} exiting={FadeOut.duration(160)}>
                <ProductCard
                  product={card}
                  width={cardWidth}
                  favourite
                  added={cardCart.inCart(card.offerVariantId)}
                  onOpen={() => router.push(productHref(card.slug))}
                  onFavourite={() => toggleFavourite(card.slug)}
                  onSimulate={startSimulation}
                  onAdd={() => cardCart.add(card.offerVariantId, card.imagePath)}
                />
              </Animated.View>
            ))}
          </View>
          {away > 0 && (
            <Text maxFontSizeMultiplier={1.3} className="mt-4 px-2 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
              {t(away === 1 ? "market.favorites.awayOne" : "market.favorites.awayMany", { count: away, city: cityName })}
            </Text>
          )}
        </View>
      )}
    </Subpage>
  );
}

function EmptyIcon() {
  const colors = useThemeColors();
  return <SymbolView name={{ ios: "heart", android: "favorite_border" }} size={30} tintColor={colors.mark} />;
}
