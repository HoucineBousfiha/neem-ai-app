import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";
import { ProductThumb } from "@/components/market/listing-parts";
import { SalesChart } from "@/components/market/sales-chart";
import { Subpage } from "@/components/menu/subpage";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { TextTabs } from "@/components/text-tabs";
import { useShopSales } from "@/lib/marketplace/shop-sales";
import { changePercent, formatMad, isMarketLocale, type LostReason, type MarketLocale, SALES_PERIODS, type SalesPeriod, SHOP_DECLINE_REASONS, type ShopDeclineReason, type ShopSales } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

/**
 * How the shop is selling (PLAN.md 7.6): what was sold in the period against the one before, day by
 * day, what sells best, and why orders were lost. Only the shop's own orders, never an estimate.
 */
export default function ShopSalesScreen() {
  const { t } = useTranslation();
  const [period, setPeriod] = useState<SalesPeriod>("month");
  const { state, refresh } = useShopSales(period);
  return (
    <Subpage
      title={t("market.sellerSales.title")}
      backLabel={t("market.myShop.back")}
      onRefresh={refresh}
      tabs={<TextTabs value={period} onChange={setPeriod} tabs={SALES_PERIODS.map((value) => ({ value, label: t(`market.sellerSales.period.${value}`) }))} />}
    >
      {state.status === "loading" ? (
        <SkeletonGroup label={t("simulationFlow.loading")} className="mt-4 gap-3">
          <Skeleton height={360} radius={14} />
          <Skeleton height={96} radius={14} />
          <Skeleton height={200} radius={14} />
        </SkeletonGroup>
      ) : state.status === "error" ? (
        <View className="mt-6">
          <ErrorState body={t("market.sellerSales.loadFailed")} onRetry={state.retry} />
        </View>
      ) : (
        <Sales key={period} sales={state.data} period={period} />
      )}
    </Subpage>
  );
}

const isDeclineReason = (reason: LostReason): reason is ShopDeclineReason => (SHOP_DECLINE_REASONS as readonly string[]).includes(reason);

function Sales({ sales, period }: { sales: ShopSales; period: SalesPeriod }) {
  const { t, i18n } = useTranslation();
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const { sold, before } = sales;
  const change = changePercent(sold.amount, before.amount);
  const tag = locale === "ar" ? "ar-u-nu-latn" : locale === "fr" ? "fr-FR" : "en-GB";
  const dayName = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString(tag, { day: "numeric", month: "short", timeZone: "UTC" });
  const facts = [
    { label: t("market.sellerSales.received"), value: String(sales.received) },
    { label: t("market.sellerSales.delivered"), value: String(sold.orders) },
    { label: t("market.sellerSales.average"), value: sold.orders > 0 ? formatMad(Math.round(sold.amount / sold.orders), locale) : "–" },
  ];
  return (
    <View className="mt-4 gap-3">
      <GlassSurface radius={14} className="p-4">
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[14px] text-foreground-muted">
          {t("market.sellerSales.sold")}
        </Text>
        <View className="mt-0.5 flex-row flex-wrap items-center gap-x-2.5">
          <Text maxFontSizeMultiplier={1.15} className="text-left font-sans-semibold text-[30px] leading-[38px] text-heading">
            {formatMad(sold.amount, locale)}
          </Text>
          {change !== null && <Change percent={change} />}
        </View>
        <Text maxFontSizeMultiplier={1.3} className="mt-1 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
          {t("market.sellerSales.before", { amount: formatMad(before.amount, locale), range: `${dayName(before.from)} – ${dayName(before.to)}` })}
        </Text>
        <View className="mt-5">
          {sold.orders > 0 ? (
            <SalesChart bars={sales.bars} period={period} locale={locale} dayName={dayName} />
          ) : (
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
              {t("market.sellerSales.emptyTitle")}
            </Text>
          )}
        </View>
        <Text maxFontSizeMultiplier={1.3} className={`${sold.orders > 0 ? "mt-4" : "mt-1"} text-left font-sans text-[13px] leading-[18px] text-foreground-muted`}>
          {t(sold.orders > 0 ? "market.sellerSales.hint" : "market.sellerSales.emptyBody")}
        </Text>
      </GlassSurface>

      <GlassSurface radius={14} className="px-4 py-1">
        {facts.map((fact, index) => (
          <Line key={fact.label} first={index === 0} label={fact.label} value={fact.value} />
        ))}
      </GlassSurface>

      {sales.best.length > 0 && (
        <View className="mt-3">
          <Title>{t("market.sellerSales.best")}</Title>
          <GlassSurface radius={14} className="px-4 py-1">
            {sales.best.map((product, index) => (
              <View key={`${product.brand} ${product.name}`}>
                {index > 0 && <Divider />}
                <View accessible className="flex-row items-center gap-3 py-3">
                  <ProductThumb imagePath={product.imagePath} icon={product.icon} size={48} />
                  <View className="flex-1">
                    <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] leading-[20px] text-heading">
                      {product.name}
                    </Text>
                    <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted">
                      {t("market.sellerSales.units", { count: product.units })}
                    </Text>
                  </View>
                  <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] text-heading">
                    {formatMad(product.amount, locale)}
                  </Text>
                </View>
              </View>
            ))}
          </GlassSurface>
        </View>
      )}

      <View className="mt-3">
        <Title>{t("market.sellerSales.lost")}</Title>
        <GlassSurface radius={14} className="px-4 py-1">
          {sales.lost.length === 0 ? (
            <Text maxFontSizeMultiplier={1.3} className="py-3 text-left font-sans text-[15px] text-foreground-muted">
              {t("market.sellerSales.lostNone")}
            </Text>
          ) : (
            sales.lost.map(({ reason, count }, index) => (
              <Line key={reason} first={index === 0} label={t(isDeclineReason(reason) ? `market.sellerOrders.reason.${reason}` : `market.sellerSales.reason.${reason}`)} value={String(count)} />
            ))
          )}
        </GlassSurface>
      </View>
    </View>
  );
}

/** "+12%": more in the brand's green, less in the plain ink (it isn't an error). */
function Change({ percent }: { percent: number }) {
  return (
    <View className={`rounded-full px-2.5 py-1 ${percent > 0 ? "bg-accent/25 dark:bg-accent/40" : "bg-surface-muted"}`}>
      <Text maxFontSizeMultiplier={1.2} className={`text-left font-sans-semibold text-[13px] ${percent > 0 ? "text-mark" : "text-foreground"}`} style={{ writingDirection: "ltr" }}>
        {`${percent > 0 ? "+" : percent < 0 ? "−" : ""}${Math.abs(percent)}%`}
      </Text>
    </View>
  );
}

function Title({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="mb-2.5 text-left font-sans-semibold text-[17px] text-heading">
      {children}
    </Text>
  );
}

function Divider() {
  const colors = useThemeColors();
  return <View style={{ height: 1, backgroundColor: colors.cardEdge }} />;
}

function Line({ label, value, first }: { label: string; value: string; first: boolean }) {
  return (
    <View>
      {!first && <Divider />}
      <View accessible className="min-h-12 flex-row items-center justify-between gap-4 py-2.5">
        <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans text-[15px] leading-[20px] text-foreground">
          {label}
        </Text>
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
          {value}
        </Text>
      </View>
    </View>
  );
}
