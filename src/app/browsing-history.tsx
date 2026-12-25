import { useUser } from "@clerk/expo";
import { router } from "expo-router";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, Text, useWindowDimensions, View } from "react-native";

import { ProductGrid, ProductGridSkeleton } from "@/components/market/product-card";
import { ShopCard } from "@/components/market/shop-card";
import { Subpage } from "@/components/menu/subpage";
import { ErrorState } from "@/components/states/error-state";
import { TextTabs } from "@/components/text-tabs";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useApi } from "@/lib/api";
import { shopCardData, shopHref } from "@/lib/marketplace/catalog";
import { useMarketCity } from "@/lib/marketplace/city";
import { openExplore } from "@/lib/marketplace/explore";
import { clearHistory, useBrowsingHistory } from "@/lib/marketplace/history";
import { isMarketLocale, type MarketLocale } from "@/shared/marketplace";

type Kind = "products" | "shops";

/**
 * Browsing history, from Profile: every product and every shop the buyer opened, by day, newest
 * first, to find again what they saw. Clear empties the list shown. For guests too (kept on the
 * device); signed in, it holds what the account opened on all its devices.
 */
export default function BrowsingHistory() {
  const { t, i18n } = useTranslation();
  const { width } = useWindowDimensions();
  const api = useApi();
  const { isSignedIn } = useUser();
  const history = useBrowsingHistory(useMarketCity(), isSignedIn === true);
  const [kind, setKind] = useState<Kind>("products");
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const room = width - 32;
  const count = history[kind].length;

  const confirmClear = () =>
    Alert.alert(t(kind === "products" ? "market.history.clearProductsTitle" : "market.history.clearShopsTitle"), t("market.history.clearBody"), [
      { text: t("market.team.cancel"), style: "cancel" },
      { text: t("market.history.clear"), style: "destructive", onPress: () => clearHistory(api, kind, isSignedIn === true) },
    ]);

  const dayName = (at: number) => {
    const day = new Date(at);
    const today = new Date();
    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    if (day.toDateString() === today.toDateString()) return t("market.history.today");
    if (day.toDateString() === yesterday.toDateString()) return t("market.history.yesterday");
    return day.toLocaleDateString(locale === "ar" ? "ar-u-nu-latn" : locale, { weekday: "long", day: "numeric", month: "long" });
  };

  return (
    <Subpage
      title={t("market.history.title")}
      backLabel={t("market.product.back")}
      onRefresh={history.refresh}
      trailing={
        count > 0 ? (
          <Pressable accessibilityRole="button" hitSlop={10} onPress={confirmClear} className="px-2 active:opacity-60">
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[15px] text-mark">
              {t("market.history.clear")}
            </Text>
          </Pressable>
        ) : undefined
      }
      tabs={
        <TextTabs
          value={kind}
          onChange={setKind}
          tabs={[
            { value: "products", label: t("market.history.products"), count: history.products.length },
            { value: "shops", label: t("market.history.shops"), count: history.shops.length },
          ]}
        />
      }
    >
      {history.status === "loading" ? (
        <View className="mt-4">
          <ProductGridSkeleton width={room} />
        </View>
      ) : history.status === "error" ? (
        <View className="mt-4">
          <ErrorState onRetry={() => void history.refresh().catch(() => {})} />
        </View>
      ) : count === 0 ? (
        <View className="items-center px-6 py-16">
          <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-center font-sans-semibold text-[17px] text-heading">
            {t(kind === "products" ? "market.history.emptyProducts" : "market.history.emptyShops")}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="mb-5 mt-1.5 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
            {t(kind === "products" ? "market.history.emptyProductsBody" : "market.history.emptyShopsBody")}
          </Text>
          <View>
            <PrimaryButton compact label={t("market.cart.explore")} onPress={() => (kind === "products" ? openExplore() : router.navigate("/home"))} />
          </View>
        </View>
      ) : kind === "products" ? (
        byDay(history.products, dayName).map(({ day, visits }) => (
          <Day key={day} name={day}>
            <ProductGrid products={visits.map((visit) => visit.card)} width={room} />
          </Day>
        ))
      ) : (
        byDay(history.shops, dayName).map(({ day, visits }) => (
          <Day key={day} name={day}>
            <View className="gap-2.5">
              {visits.map(({ shop }) => (
                <ShopCard key={shop.slug} shop={shopCardData(shop, locale)} width={room} onPress={() => router.push(shopHref(shop.slug))} />
              ))}
            </View>
          </Day>
        ))
      )}
    </Subpage>
  );
}

/** Visits (newest first) gathered under the day they were made. */
function byDay<T extends { at: number }>(visits: T[], nameOf: (at: number) => string) {
  const days: { day: string; visits: T[] }[] = [];
  for (const visit of visits) {
    const day = nameOf(visit.at);
    const last = days.at(-1);
    if (last?.day === day) last.visits.push(visit);
    else days.push({ day, visits: [visit] });
  }
  return days;
}

function Day({ name, children }: { name: string; children: ReactNode }) {
  return (
    <View className="mt-4">
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="mb-2.5 text-left font-sans-semibold text-[16px] text-heading">
        {name}
      </Text>
      {children}
    </View>
  );
}
