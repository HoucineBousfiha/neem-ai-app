import { router, useLocalSearchParams } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Text, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";

import { GlassSurface } from "@/components/glass/glass-surface";
import { CartButton } from "@/components/market/cart-button";
import { CARD_GAP, gridCardWidth, ProductCard, ProductGrid, ProductGridSkeleton } from "@/components/market/product-card";
import { ShopCard } from "@/components/market/shop-card";
import { Subpage } from "@/components/menu/subpage";
import { ErrorState } from "@/components/states/error-state";
import { TextTabs } from "@/components/text-tabs";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useAccount } from "@/lib/account";
import { shopCardData, shopHref, type ShopSummary } from "@/lib/marketplace/catalog";
import { useMarketCity } from "@/lib/marketplace/city";
import { openExplore } from "@/lib/marketplace/explore";
import { useFavoriteCards, useFavorites } from "@/lib/marketplace/favorites";
import { useFollows } from "@/lib/marketplace/follows";
import { useMarketplaceMeta } from "@/lib/marketplace-meta";
import { isMarketLocale, pickLocalized } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

/** Subpage's side padding. */
const GUTTER = 16;

type Tab = "products" | "shops";

/** The signed-in buyer's favorites: the products they keep, and the shops they follow with what is new in them. */
export default function Favorites() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === "shops" ? "shops" : "products");
  const city = useMarketCity();
  const { state: account } = useAccount();
  const signedIn = account.status === "ready";
  const products = useFavoriteCards(city, signedIn);
  const follows = useFollows(city, signedIn);
  const shops = follows.state.status === "ready" ? follows.state.data.shops.filter((shop) => follows.has(shop.slug)) : undefined;
  const hearts = useFavorites();
  const kept = products.state.status === "ready" ? products.state.data.slugs.filter((slug) => hearts.has(slug)).length : undefined;

  return (
    <Subpage
      title={t("market.favorites.title")}
      backLabel={t("market.product.back")}
      onRefresh={() => Promise.all([products.refresh(), follows.refresh()])}
      trailing={<CartButton plain />}
      tabs={
        <TextTabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "products", label: t("market.history.products"), count: kept },
            { value: "shops", label: t("market.history.shops"), count: shops?.length },
          ]}
        />
      }
    >
      {tab === "products" ? <Products state={products.state} city={city} /> : <Shops state={follows.state} shops={shops ?? []} />}
    </Subpage>
  );
}

/** Newest first, as cards that can be bought in the delivery city. A heart taken off here takes the card away at once. */
function Products({ state, city }: { state: ReturnType<typeof useFavoriteCards>["state"]; city: string }) {
  const { t, i18n } = useTranslation();
  const viewport = useWindowDimensions();
  const meta = useMarketplaceMeta();
  const favourites = useFavorites();
  const locale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const cityNames = meta.status === "ready" ? meta.meta.cities.find((entry) => entry.id === city)?.names : undefined;
  const cityName = cityNames ? pickLocalized(cityNames, locale) : "";
  const cardWidth = gridCardWidth(viewport.width - GUTTER * 2);

  // Hearts taken off since the list was read leave at once; added ones come with the next read.
  const cards = state.status === "ready" ? state.data.cards.filter((card) => favourites.has(card.slug)) : [];
  const away = state.status === "ready" ? state.data.slugs.filter((slug) => favourites.has(slug) && !cards.some((card) => card.slug === slug)).length : 0;

  return (
    <>
      {state.status === "loading" ? (
        <View className="mt-4">
          <ProductGridSkeleton width={viewport.width - GUTTER * 2} />
        </View>
      ) : state.status === "error" ? (
        <View className="mt-6">
          <ErrorState body={t("market.favorites.loadFailed")} onRetry={state.retry} />
        </View>
      ) : cards.length === 0 && away === 0 ? (
        <Empty title={t("market.favorites.emptyTitle")} body={t("market.favorites.emptyBody")} icon={{ ios: "heart", android: "favorite_border" }} onExplore={() => openExplore()} />
      ) : (
        <View className="mt-4">
          <View className="flex-row flex-wrap" style={{ gap: CARD_GAP }}>
            {cards.map((card) => (
              <Animated.View key={card.slug} layout={LinearTransition.duration(240)} exiting={FadeOut.duration(160)}>
                <ProductCard product={card} width={cardWidth} />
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
    </>
  );
}

/** The shops followed, the last one first, then what they put on sale lately. */
function Shops({ state, shops }: { state: ReturnType<typeof useFollows>["state"]; shops: ShopSummary[] }) {
  const { t, i18n } = useTranslation();
  const room = useWindowDimensions().width - GUTTER * 2;
  const locale = isMarketLocale(i18n.language) ? i18n.language : "en";
  if (state.status === "loading")
    return (
      <View className="mt-4">
        <ProductGridSkeleton width={room} />
      </View>
    );
  if (state.status === "error")
    return (
      <View className="mt-6">
        <ErrorState body={t("market.follows.loadFailed")} onRetry={state.retry} />
      </View>
    );
  if (shops.length === 0)
    return <Empty title={t("market.follows.emptyTitle")} body={t("market.follows.emptyBody")} icon={{ ios: "storefront", android: "storefront" }} onExplore={() => openExplore({ shops: true })} />;
  return (
    <View className="mt-4 gap-6">
      <View className="gap-2.5">
        {shops.map((shop) => (
          <ShopCard key={shop.slug} shop={shopCardData(shop, locale)} width={room} onPress={() => router.push(shopHref(shop.slug))} />
        ))}
      </View>
      {state.data.newest.length > 0 && (
        <View>
          <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="mb-2.5 text-left font-sans-semibold text-[17px] text-heading">
            {t("market.follows.newest")}
          </Text>
          <ProductGrid products={state.data.newest} width={room} />
        </View>
      )}
    </View>
  );
}

function Empty({ title, body, icon, onExplore }: { title: string; body: string; icon: SymbolViewProps["name"]; onExplore: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
      <Animated.View entering={FadeIn.duration(220)}>
        <GlassSurface radius={16} className="mt-6 items-center px-6 py-8">
          <SymbolView name={icon} size={30} tintColor={colors.mark} />
          <Text maxFontSizeMultiplier={1.2} className="mt-3 text-center font-sans-semibold text-[18px] leading-[23px] text-heading">
            {title}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
            {body}
          </Text>
          <View className="mt-5">
            <PrimaryButton compact label={t("market.cart.explore")} onPress={onExplore} />
          </View>
        </GlassSurface>
      </Animated.View>
  );
}
