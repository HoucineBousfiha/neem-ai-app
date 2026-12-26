import { useAuth } from "@clerk/expo";
import { type Href, router, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { StepFlow } from "@/components/flow/step-flow";
import { GlassSurface } from "@/components/glass/glass-surface";
import { FilterChip } from "@/components/market/filter-chip";
import { ProductThumb } from "@/components/market/listing-parts";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { TextInput } from "@/components/text-input";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useApi } from "@/lib/api";
import { selectionHaptic } from "@/lib/haptics";
import { type Listing, useMyProducts } from "@/lib/marketplace/my-products";
import { promoDay, promoLine, sendPromotion } from "@/lib/marketplace/promotions";
import { addDays, canPromote, daysProblem, formatMad, isMarketLocale, type MarketLocale, MAX_PROMO_PRODUCTS, moroccoDay, percentOk, PROMO_LENGTHS, PROMO_PERCENTS, promoPrice, promotionLength } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** The days offered to start on, one tap each. */
const START_DAYS = 31;

/** A new promotion (PLAN.md 7.6), in three steps: which products, how much off, for how long. */
export default function NewPromotion() {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const api = useApi();
  const { userId } = useAuth();
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const { products, reload } = useMyProducts();
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  const [today] = useState(() => moroccoDay(new Date()));
  const [index, setIndex] = useState(0);
  const [tried, setTried] = useState(false);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [percent, setPercent] = useState("20");
  const [from, setFrom] = useState(today);
  const [length, setLength] = useState<number>(7);
  const to = addDays(from, length - 1);

  // Not the ones Neem still checks; one already in a promotion shows, and says until when.
  const listings = products.status === "ready" ? products.listings.filter((item) => item.promotion || canPromote(item)) : [];
  const free = listings.filter(canPromote);
  const chosen = free.filter((item) => picked.has(item.slug));
  const off = Number(percent);
  const problem =
    index === 0 ? (chosen.length === 0 ? "products" : chosen.length > MAX_PROMO_PRODUCTS ? "too_many" : null) : index === 1 ? (percentOk(off) ? null : "percent") : daysProblem({ from, to }, today);

  const close = () => (router.canGoBack() ? router.back() : router.replace("/my-shop/promotions" as Href));
  const go = (next: number) => {
    setTried(false);
    setIndex(next);
  };
  const next = () => {
    setTried(true);
    if (problem) return;
    if (index < 2) return go(index + 1);
    if (!userId) return;
    sendPromotion(api, userId, { percent: off, from, to, products: chosen.map(({ slug, name, brand, imagePath, icon }) => ({ slug, name, brand, imagePath, icon })) }, today);
    close();
  };
  const toggle = (slug: string) => {
    selectionHaptic();
    setPicked((now) => {
      const set = new Set(now);
      if (!set.delete(slug)) set.add(slug);
      return set;
    });
  };

  return (
    <StepFlow
      steps={[
        { key: "products", title: t("market.promotions.productsTitle"), subtitle: t("market.promotions.productsSubtitle") },
        { key: "percent", title: t("market.promotions.percentTitle"), subtitle: t("market.promotions.percentSubtitle") },
        { key: "days", title: t("market.promotions.daysTitle"), subtitle: t("market.promotions.daysSubtitle") },
      ]}
      index={index}
      onBack={() => go(index - 1)}
      onClose={close}
      footer={
        <>
          {tried && problem ? (
            <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.3} className="mb-2 text-center font-sans-medium text-[13px]" style={{ color: colors.danger }}>
              {t(`market.promotions.errors.${problem}`)}
            </Text>
          ) : index === 0 && chosen.length > 0 ? (
            <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.3} className="mb-2 text-center font-sans text-[13px] text-foreground-muted">
              {t("market.promotions.chosen", { count: chosen.length })}
            </Text>
          ) : null}
          <PrimaryButton
            label={index < 2 ? t("flow.continue") : from === today ? t("market.promotions.start") : t("market.promotions.plan")}
            disabled={index === 0 && free.length === 0}
            onPress={next}
          />
        </>
      }
    >
      {index === 0 ? (
        products.status === "loading" ? (
          <SkeletonGroup label={t("simulationFlow.loading")} className="gap-3">
            <Skeleton height={48} radius={16} />
            <Skeleton height={300} radius={16} />
          </SkeletonGroup>
        ) : products.status === "error" ? (
          <ErrorState title={t("market.listing.loadFailed")} onRetry={() => void reload()} />
        ) : (
          <Products listings={listings} free={free} picked={picked} toggle={toggle} setPicked={setPicked} query={query} setQuery={setQuery} locale={locale} />
        )
      ) : index === 1 ? (
        <>
          <View accessibilityRole="radiogroup" className="flex-row flex-wrap gap-2">
            {PROMO_PERCENTS.map((value) => (
              <FilterChip key={value} label={locale === "fr" ? `${value}\u00A0%` : `${value}%`} active={off === value} onPress={() => setPercent(String(value))} />
            ))}
          </View>
          <Text maxFontSizeMultiplier={1.2} className="mb-1.5 mt-5 text-left font-sans-medium text-[14px] text-heading">
            {t("market.promotions.percentOther")}
          </Text>
          <View
            className="h-[52px] w-[132px] flex-row items-center gap-2 rounded-2xl border border-input/80 bg-surface px-4"
            style={tried && problem ? { borderColor: colors.danger } : undefined}
          >
            <TextInput
              accessibilityLabel={t("market.promotions.percentOther")}
              value={percent}
              onChangeText={(value) => setPercent(value.replace(/\D/g, ""))}
              keyboardType="number-pad"
              maxLength={2}
              className="h-full flex-1 text-left font-sans-semibold text-[18px] text-foreground"
            />
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[16px] text-foreground-muted">
              %
            </Text>
          </View>
          {percentOk(off) && (
            <>
              <Heading>{t("market.promotions.priceNow")}</Heading>
              <Prices items={chosen} percent={off} locale={locale} />
              <Text maxFontSizeMultiplier={1.3} className="mt-3 px-1 text-left font-sans text-[13px] leading-[19px] text-foreground-muted">
                {t("market.promotions.honest")}
              </Text>
            </>
          )}
        </>
      ) : (
        <>
          <Heading first>{t("market.promotions.starts")}</Heading>
          <DayRow
            days={Array.from({ length: START_DAYS }, (_, day) => addDays(today, day))}
            chosen={from}
            label={(day, i) => (i === 0 ? t("market.promotions.today") : i === 1 ? t("market.promotions.tomorrow") : promoDay(day, locale, true))}
            onChoose={setFrom}
          />
          <Heading>{t("market.promotions.lasts")}</Heading>
          <View accessibilityRole="radiogroup" className="flex-row flex-wrap gap-2">
            {PROMO_LENGTHS.map((days) => (
              <FilterChip key={days} label={t("market.promotions.dayCount", { count: days })} active={length === days} onPress={() => setLength(days)} />
            ))}
          </View>
          <Heading>{t("market.promotions.lastDay")}</Heading>
          <DayRow
            days={Array.from({ length: 30 }, (_, day) => addDays(from, day))}
            chosen={to}
            label={(day) => promoDay(day, locale, true)}
            onChoose={(day) => setLength(promotionLength({ from, to: day }))}
          />
          <Heading>{t("market.promotions.summary")}</Heading>
          <GlassSurface radius={16} className="p-4">
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[20px] leading-[26px] text-heading">
              {t("market.promotions.off", { percent: off })}
            </Text>
            <Text maxFontSizeMultiplier={1.3} className="mt-1 text-left font-sans text-[15px] leading-[22px] text-foreground">
              {from === to ? t("market.promotions.oneDay", { from: promoDay(from, locale) }) : t("market.promotions.days", { from: promoDay(from, locale), to: promoDay(to, locale) })}
            </Text>
            <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[15px] leading-[22px] text-foreground-muted">
              {t("market.promotions.count", { count: chosen.length })}
            </Text>
          </GlassSurface>
        </>
      )}
    </StepFlow>
  );
}

/** Days to choose from, sideways. The chosen one is always in view, also when it was set from elsewhere (how long it lasts). */
function DayRow({ days, chosen, label, onChoose }: { days: string[]; chosen: string; label: (day: string, index: number) => string; onChoose: (day: string) => void }) {
  const row = useRef<ScrollView>(null);
  const { width } = useWindowDimensions();
  const [places, setPlaces] = useState<Record<string, { x: number; width: number }>>({});
  const place = places[chosen];
  const shown = useRef(false);
  useEffect(() => {
    if (!place) return;
    row.current?.scrollTo({ x: Math.max(0, place.x - (width - place.width) / 2), animated: shown.current });
    shown.current = true;
  }, [place, width]);
  return (
    <ScrollView ref={row} horizontal showsHorizontalScrollIndicator={false} className="-mx-4" contentContainerClassName="gap-2 px-4">
      {days.map((day, i) => (
        <View
          key={day}
          onLayout={({ nativeEvent: { layout } }) =>
            setPlaces((now) => (now[day]?.x === layout.x && now[day].width === layout.width ? now : { ...now, [day]: { x: layout.x, width: layout.width } }))
          }
        >
          <FilterChip label={label(day, i)} active={day === chosen} onPress={() => onChoose(day)} />
        </View>
      ))}
    </ScrollView>
  );
}

function Heading({ first = false, children }: { first?: boolean; children: ReactNode }) {
  return (
    <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className={`mb-2.5 text-left font-sans-semibold text-[16px] text-heading ${first ? "" : "mt-7"}`}>
      {children}
    </Text>
  );
}

const Divider = () => <View className="mx-4 bg-border" style={{ height: StyleSheet.hairlineWidth }} />;

function Products({ listings, free, picked, toggle, setPicked, query, setQuery, locale }: {
  listings: Listing[];
  free: Listing[];
  picked: ReadonlySet<string>;
  toggle: (slug: string) => void;
  setPicked: (next: ReadonlySet<string>) => void;
  query: string;
  setQuery: (query: string) => void;
  locale: MarketLocale;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  if (listings.length === 0)
    return (
      <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[15px] leading-[22px] text-foreground-muted">
        {t("market.promotions.noProducts")}
      </Text>
    );
  const words = plain(query).split(/\s+/).filter(Boolean);
  const shown = listings.filter((item) => words.every((word) => plain(`${item.brand} ${item.name}`).includes(word)));
  const all = free.length > 0 && free.every((item) => picked.has(item.slug));
  return (
    <>
      {listings.length > 6 && (
        <TextInput
          accessibilityLabel={t("market.promotions.find")}
          value={query}
          onChangeText={setQuery}
          placeholder={t("market.promotions.find")}
          placeholderTextColor={colors.foregroundSubtle}
          autoCorrect={false}
          returnKeyType="search"
          className="mb-3 h-[48px] rounded-2xl border border-input/80 bg-surface px-4 text-left font-sans text-body-lg text-foreground"
        />
      )}
      {free.length > 1 && words.length === 0 && (
        <Pressable accessibilityRole="button" hitSlop={6} onPress={() => setPicked(all ? new Set() : new Set(free.map((item) => item.slug)))} className="mb-1 min-h-10 justify-center self-end active:opacity-60">
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] text-mark">
            {t(all ? "market.promotions.none" : "market.promotions.all")}
          </Text>
        </Pressable>
      )}
      {shown.length === 0 ? (
        <Text maxFontSizeMultiplier={1.3} className="mt-3 text-left font-sans text-[15px] text-foreground-muted">
          {t("market.promotions.noMatch")}
        </Text>
      ) : (
        <GlassSurface radius={16} className="overflow-hidden">
          {shown.map((item, i) => {
            const can = canPromote(item);
            const on = can && picked.has(item.slug);
            return (
              <View key={item.slug}>
                {i > 0 && <Divider />}
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on, disabled: !can }}
                  disabled={!can}
                  onPress={() => toggle(item.slug)}
                  className="min-h-[72px] flex-row items-center gap-3 px-3.5 py-2.5 active:opacity-70"
                >
                  <ProductThumb imagePath={item.imagePath} localImage={item.localImage} icon={item.icon} size={52} />
                  <View className="flex-1">
                    <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans text-[12px] text-foreground-muted">
                      {item.brand}
                    </Text>
                    <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] leading-[20px] text-heading">
                      {item.name}
                    </Text>
                    <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted">
                      {item.promotion ? promoLine(item.promotion, locale) : item.fromPrice !== null ? formatMad(item.fromPrice, locale) : ""}
                    </Text>
                  </View>
                  {can && <SymbolView name={on ? { ios: "checkmark.circle.fill", android: "check_circle" } : { ios: "circle", android: "radio_button_unchecked" }} size={25} tintColor={on ? colors.brand : colors.foregroundSubtle} />}
                </Pressable>
              </View>
            );
          })}
        </GlassSurface>
      )}
    </>
  );
}

const SAMPLE = 4;

/** What it does to the prices, on the first few products. */
function Prices({ items, percent, locale }: { items: Listing[]; percent: number; locale: MarketLocale }) {
  const { t } = useTranslation();
  const priced = items.filter((item) => item.fromPrice !== null);
  return (
    <GlassSurface radius={16} className="overflow-hidden">
      {priced.slice(0, SAMPLE).map((item, i) => (
        <View key={item.slug}>
          {i > 0 && <Divider />}
          <View accessible className="min-h-14 flex-row items-center gap-3 px-4 py-2.5">
            <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="flex-1 text-left font-sans text-[14px] leading-[19px] text-foreground">
              {item.name}
            </Text>
            <View className="items-end">
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
                {formatMad(promoPrice(item.fromPrice!, percent), locale)}
              </Text>
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[13px] text-foreground-muted line-through">
                {formatMad(item.fromPrice!, locale)}
              </Text>
            </View>
          </View>
        </View>
      ))}
      {priced.length > SAMPLE && (
        <>
          <Divider />
          <Text maxFontSizeMultiplier={1.2} className="px-4 py-3 text-left font-sans text-[13px] text-foreground-muted">
            {t("market.promotions.more", { count: priced.length - SAMPLE })}
          </Text>
        </>
      )}
    </GlassSurface>
  );
}
