import { type Href, router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";
import { ProductThumb } from "@/components/market/listing-parts";
import { Subpage } from "@/components/menu/subpage";
import { PulseDots, Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useApi } from "@/lib/api";
import { promoDay, type ShownPromotion, stopPromotionSoon, useShopPromotions } from "@/lib/marketplace/promotions";
import { isMarketLocale, type MarketLocale } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

const STATES = ["running", "coming", "ended"] as const;

/** The shop's promotions (PLAN.md 7.6): running, planned and the latest ended, with "New promotion" pinned. */
export default function Promotions() {
  const { t } = useTranslation();
  const { state, promotions, refresh } = useShopPromotions();
  return (
    <Subpage
      title={t("market.promotions.title")}
      backLabel={t("market.myShop.back")}
      onRefresh={refresh}
      footer={promotions ? <PrimaryButton label={t("market.promotions.add")} onPress={() => router.push("/my-shop/promotions/new" as Href)} /> : undefined}
    >
      {promotions ? (
        promotions.length === 0 ? (
          <Empty />
        ) : (
          STATES.map((group) => {
            const items = promotions.filter((item) => item.state === group);
            return items.length === 0 ? null : (
              <View key={group} className="mt-6 gap-3">
                <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[17px] text-heading">
                  {t(`market.promotions.${group}`)}
                </Text>
                {items.map((item) => (
                  <PromotionCard key={item.id} promotion={item} />
                ))}
              </View>
            );
          })
        )
      ) : state.status === "error" ? (
        <View className="mt-7">
          <ErrorState title={t("market.promotions.loadFailed")} onRetry={state.retry} />
        </View>
      ) : (
        <SkeletonGroup label={t("simulationFlow.loading")} className="mt-7 gap-3">
          <Skeleton height={176} radius={16} />
          <Skeleton height={176} radius={16} />
        </SkeletonGroup>
      )}
    </Subpage>
  );
}

function Empty() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <View className="mt-14 items-center px-6">
      <View className="h-20 w-20 items-center justify-center rounded-full" style={{ backgroundColor: colors.marketBadge }}>
        <SymbolView name={{ ios: "tag", android: "sell" }} size={34} weight="light" tintColor={colors.mark} />
      </View>
      <Text maxFontSizeMultiplier={1.2} className="mt-5 text-center font-sans-semibold text-[18px] text-heading">
        {t("market.promotions.emptyTitle")}
      </Text>
      <Text maxFontSizeMultiplier={1.3} className="mt-2 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
        {t("market.promotions.emptyBody")}
      </Text>
    </View>
  );
}

/** How many products show before "Show all products". */
const FEW = 3;

function PromotionCard({ promotion }: { promotion: ShownPromotion }) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const api = useApi();
  const [open, setOpen] = useState(false);
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const { percent, from, to, state, products, sync } = promotion;
  const coming = state === "coming";
  const ask = () =>
    Alert.alert(t(coming ? "market.promotions.cancelTitle" : "market.promotions.stopTitle"), t(coming ? "market.promotions.cancelBody" : "market.promotions.stopBody"), [
      { text: t("market.promotions.keep"), style: "cancel" },
      { text: t(coming ? "market.promotions.cancel" : "market.promotions.stop"), style: "destructive", onPress: () => void stopPromotionSoon(api, promotion) },
    ]);
  return (
    <GlassSurface radius={16} className="p-4">
      <Text maxFontSizeMultiplier={1.2} className={`text-left font-sans-semibold text-[20px] leading-[26px] ${state === "ended" ? "text-foreground-muted" : "text-heading"}`}>
        {t("market.promotions.off", { percent })}
      </Text>
      <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[15px] leading-[21px] text-foreground">
        {from === to ? t("market.promotions.oneDay", { from: promoDay(from, locale) }) : t("market.promotions.days", { from: promoDay(from, locale), to: promoDay(to, locale) })}
      </Text>
      {promotion.stopped && (
        <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted">
          {t("market.promotions.cancelled")}
        </Text>
      )}
      <View className="mt-3 gap-2.5">
        {(open ? products : products.slice(0, FEW)).map((product) => (
          <View key={product.slug} accessible className="flex-row items-center gap-3">
            <ProductThumb imagePath={product.imagePath} icon={product.icon} size={40} />
            <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="flex-1 text-left font-sans text-[14px] leading-[19px] text-foreground">
              {`${product.brand} ${product.name}`}
            </Text>
          </View>
        ))}
      </View>
      {products.length > FEW && (
        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setOpen(!open)} className="mt-3 self-start active:opacity-60">
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] text-mark">
            {open ? t("market.promotions.showLess") : `${t("market.promotions.showAll")} (${products.length})`}
          </Text>
        </Pressable>
      )}
      {sync?.status === "sending" ? (
        <View className="mt-3 flex-row items-center gap-2">
          <PulseDots color={colors.mark} />
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[13px] text-foreground-muted">
            {t("market.promotions.sending")}
          </Text>
        </View>
      ) : sync?.status === "failed" ? (
        <View className="mt-3 flex-row flex-wrap items-center gap-x-3 gap-y-1">
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[14px]" style={{ color: colors.danger }}>
            {t("market.promotions.notSaved")}
          </Text>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={sync.retry} className="active:opacity-60">
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] text-mark">
              {t("market.myShop.tryAgain")}
            </Text>
          </Pressable>
        </View>
      ) : state !== "ended" ? (
        <>
          <View className="mt-3.5 bg-border" style={{ height: StyleSheet.hairlineWidth }} />
          <Pressable accessibilityRole="button" onPress={ask} className="-mb-2 min-h-11 justify-center self-start active:opacity-60">
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px]" style={{ color: colors.danger }}>
              {t(coming ? "market.promotions.cancel" : "market.promotions.stop")}
            </Text>
          </Pressable>
        </>
      ) : null}
    </GlassSurface>
  );
}
