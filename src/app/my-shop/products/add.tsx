import { type Href, router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { StepFlow } from "@/components/flow/step-flow";
import { GlassSurface } from "@/components/glass/glass-surface";
import { ProductSummary, ProductThumb } from "@/components/market/listing-parts";
import { OfferEditor, useOfferForm } from "@/components/market/offer-editor";
import { PulseDots, Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { SecondaryButton } from "@/components/simulation-flow/parts";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useApi } from "@/lib/api";
import { type CatalogMatches, offerHref, sendOffer, useCatalogMatches, useOfferDraft } from "@/lib/marketplace/my-products";
import { isMarketLocale, type MarketLocale } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";
import { alerts } from "@/lib/alerts";

/**
 * Add a product (seller listing, PLAN.md 7.2), in two steps over the whole screen: find it in the
 * catalog first ("Is it one of these?"), then set the shop's price and stock for each size, live at
 * once. When it isn't in the catalog, the seller goes on to add it as a new product (reviewed by Neem).
 */
export default function AddProduct() {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const api = useApi();
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const matches = useCatalogMatches(query);
  const { state: draftState, retry } = useOfferDraft(picked ?? undefined);
  const draft = picked && draftState.status === "ready" ? draftState.draft : null;
  const form = useOfferForm(draft, locale);
  const index = picked ? 1 : 0;

  const close = () => (router.canGoBack() ? router.back() : router.replace("/my-shop/products" as Href));
  const addNew = () => router.replace({ pathname: "/my-shop/products/new", params: { name: query.trim() } } as unknown as Href);
  const save = () => {
    setTried(true);
    if (!draft || !form.check.clean) return;
    sendOffer(api, {
      slug: draft.product.slug,
      form: form.check.clean,
      locale,
      product: { name: draft.product.name, brand: draft.product.brand, imagePath: draft.product.imagePath, icon: draft.product.icon },
      inReview: draft.product.status === "pending_review",
    });
    close();
    alerts.success({ id: `offer:${draft.product.slug}`, title: t("alerts.offerSaved"), message: draft.product.name });
  };

  return (
    <StepFlow
      steps={[
        { key: "find", title: t("market.listing.findTitle"), subtitle: t("market.listing.findSubtitle") },
        { key: "price", title: t("market.listing.priceTitle"), subtitle: t("market.listing.priceSubtitle") },
      ]}
      index={index}
      onBack={() => {
        setPicked(null);
        setTried(false);
      }}
      onClose={close}
      scroll={index === 1}
      footer={
        index === 0 ? (
          <SecondaryButton label={t("market.listing.notInList")} icon={{ ios: "plus.circle", android: "add_circle" }} onPress={addNew} />
        ) : (
          <>
            {tried && !form.check.clean && draft && (
              <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.3} className="mb-2 text-center font-sans-medium text-[13px]" style={{ color: colors.danger }}>
                {t("market.myShop.fixFields")}
              </Text>
            )}
            <PrimaryButton label={t("market.listing.putOnSale")} icon={{ ios: "checkmark", android: "check" }} disabled={!draft} onPress={save} />
          </>
        )
      }
    >
      {index === 0 ? (
        <Find query={query} onQuery={setQuery} matches={matches} onPick={setPicked} />
      ) : draftState.status === "loading" ? (
        <SkeletonGroup label={t("simulationFlow.loading")} className="gap-4">
          <Skeleton height={82} radius={22} />
          <Skeleton height={210} radius={24} />
        </SkeletonGroup>
      ) : draftState.status === "error" ? (
        <ErrorState title={t("market.listing.loadFailed")} onRetry={retry} />
      ) : (
        <>
          <ProductSummary name={draftState.draft.product.name} brand={draftState.draft.product.brand} imagePath={draftState.draft.product.imagePath} icon={draftState.draft.product.icon} />
          <OfferEditor form={form} showErrors={tried} />
        </>
      )}
    </StepFlow>
  );
}

function Find({
  query,
  onQuery,
  matches,
  onPick,
}: {
  query: string;
  onQuery: (query: string) => void;
  matches: ReturnType<typeof useCatalogMatches>;
  onPick: (slug: string) => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const products: CatalogMatches["products"] | null = matches.status === "ready" || matches.status === "loading" ? (matches.matches?.products ?? null) : null;

  return (
    <View className="flex-1">
      <View className="px-5">
        <View className="h-[52px] flex-row items-center gap-3 rounded-full border px-5" style={{ backgroundColor: colors.searchField, borderColor: colors.searchFieldEdge }}>
          <SymbolView name={{ ios: "magnifyingglass", android: "search" }} size={18} tintColor={colors.mark} />
          <TextInput
            accessibilityLabel={t("market.listing.findPlaceholder")}
            value={query}
            onChangeText={onQuery}
            placeholder={t("market.listing.findPlaceholder")}
            placeholderTextColor={colors.foregroundMuted}
            autoFocus
            autoCorrect={false}
            autoCapitalize="none"
            spellCheck={false}
            returnKeyType="search"
            className="h-full flex-1 font-sans text-body-lg text-foreground"
            style={{ textAlign: "auto" }}
          />
          {matches.status === "loading" && <PulseDots color={colors.mark} />}
          {query.length > 0 && (
            <Pressable accessibilityRole="button" accessibilityLabel={t("market.listing.clearSearch")} hitSlop={10} onPress={() => onQuery("")} className="active:opacity-60">
              <SymbolView name={{ ios: "xmark.circle.fill", android: "cancel" }} size={18} tintColor={colors.foregroundSubtle} />
            </Pressable>
          )}
        </View>
      </View>

      <ScrollView className="flex-1" contentContainerClassName="px-5 pt-4" contentContainerStyle={{ paddingBottom: 24 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {matches.status === "idle" ? (
          <Hint icon={{ ios: "text.magnifyingglass", android: "manage_search" }} text={t("market.listing.findHint")} />
        ) : matches.status === "error" ? (
          <Hint icon={{ ios: "wifi.exclamationmark", android: "wifi_off" }} text={t("market.listing.findFailed")} />
        ) : products === null ? (
          <SkeletonGroup label={t("simulationFlow.loading")} className="gap-3">
            <Skeleton height={76} radius={22} />
            <Skeleton height={76} radius={22} />
          </SkeletonGroup>
        ) : products.length === 0 ? (
          <Hint icon={{ ios: "shippingbox", android: "inventory_2" }} text={t("market.listing.noMatch", { query: query.trim() })} />
        ) : (
          <>
            <Text maxFontSizeMultiplier={1.2} className={`mb-2.5 px-2 text-left font-sans-semibold text-[13px] text-foreground-muted ${I18nManager.isRTL ? "" : "uppercase tracking-[0.6px]"}`}>
              {t("market.listing.isItOne")}
            </Text>
            <GlassSurface radius={24} className="overflow-hidden">
              {products.map((product, i) => (
                <View key={product.slug}>
                  {i > 0 && <View className="mx-4 bg-border" style={{ height: StyleSheet.hairlineWidth }} />}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => (product.listed ? router.replace(offerHref(product.slug)) : onPick(product.slug))}
                    className="flex-row items-center gap-3.5 px-3.5 py-3 active:opacity-70"
                  >
                    <ProductThumb imagePath={product.imagePath} icon={product.icon} size={54} />
                    <View className="flex-1">
                      <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="text-left font-sans text-[12px] text-foreground-muted">
                        {product.brand}
                      </Text>
                      <Text maxFontSizeMultiplier={1.2} numberOfLines={2} className="text-left font-sans-semibold text-[15px] leading-[20px] text-heading">
                        {product.name}
                      </Text>
                      <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="mt-0.5 text-left font-sans text-[12px]" style={{ color: product.listed ? colors.mark : colors.foregroundMuted }}>
                        {product.listed ? t("market.listing.alreadyListed") : product.inReview ? t("market.listing.state.in_review") : product.sizes.join(" · ")}
                      </Text>
                    </View>
                    <SymbolView
                      name={{ ios: "chevron.right", android: "chevron_right" }}
                      size={12}
                      weight="semibold"
                      tintColor={colors.foregroundSubtle}
                      style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}
                    />
                  </Pressable>
                </View>
              ))}
            </GlassSurface>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Hint({ icon, text }: { icon: React.ComponentProps<typeof SymbolView>["name"]; text: string }) {
  const colors = useThemeColors();
  return (
    <View className="mt-10 items-center px-8">
      <SymbolView name={icon} size={34} weight="light" tintColor={colors.mark} />
      <Text maxFontSizeMultiplier={1.3} className="mt-3 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
        {text}
      </Text>
    </View>
  );
}
