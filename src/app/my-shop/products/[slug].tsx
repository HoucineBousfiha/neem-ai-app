import { type Href, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SymbolView } from "expo-symbols";
import { I18nManager, Pressable, Text, View } from "react-native";

import { StepFlow } from "@/components/flow/step-flow";
import { GLASS_LITE } from "@/components/glass/glass-surface";
import { ListingStatePill, ProductSummary } from "@/components/market/listing-parts";
import { OfferEditor, useOfferForm } from "@/components/market/offer-editor";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useApi } from "@/lib/api";
import { useCorrectionSent } from "@/lib/marketplace/corrections";
import { sendOffer, useMyProducts, useOfferDraft } from "@/lib/marketplace/my-products";
import { isMarketLocale, type MarketLocale } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";
import { alerts } from "@/lib/alerts";

/**
 * A listing's offer (seller listing, PLAN.md 7.2): the shop's price, former price and stock for each
 * size, on sale or paused, and its note to buyers, over the whole screen. Saving goes back to My
 * products at once; the save runs in the background (rule 6).
 */
export default function OfferPage() {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const api = useApi();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const { state, retry } = useOfferDraft(slug);
  const draft = state.status === "ready" ? state.draft : null;
  const form = useOfferForm(draft, locale);
  const [tried, setTried] = useState(false);
  const { products } = useMyProducts();
  const listing = products.status === "ready" ? products.listings.find((item) => item.slug === slug) : undefined;
  const correctionSent = useCorrectionSent(slug);

  const close = () => (router.canGoBack() ? router.back() : router.replace("/my-shop/products" as Href));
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
      steps={[{ key: "offer", title: draft?.offer ? t("market.listing.editTitle") : t("market.listing.priceTitle"), subtitle: t("market.listing.priceSubtitle") }]}
      index={0}
      onBack={close}
      onClose={close}
      footer={
        <>
          {tried && !form.check.clean && draft && (
            <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.3} className="mb-2 text-center font-sans-medium text-[13px]" style={{ color: colors.danger }}>
              {t("market.myShop.fixFields")}
            </Text>
          )}
          <PrimaryButton label={draft?.offer ? t("market.myShop.save") : t("market.listing.putOnSale")} disabled={!draft} onPress={save} />
        </>
      }
    >
      {state.status === "loading" ? (
        <SkeletonGroup label={t("simulationFlow.loading")} className="gap-4">
          <Skeleton height={82} radius={22} />
          <Skeleton height={210} radius={24} />
          <Skeleton height={150} radius={24} />
        </SkeletonGroup>
      ) : state.status === "error" ? (
        <ErrorState title={state.notFound ? t("market.listing.notFound") : t("market.listing.loadFailed")} onRetry={state.notFound ? undefined : retry} />
      ) : (
        <>
          <ProductSummary
            name={state.draft.product.name}
            brand={state.draft.product.brand}
            imagePath={state.draft.product.imagePath}
            icon={state.draft.product.icon}
            trailing={listing && !listing.sync ? <View className="self-start"><ListingStatePill state={listing.state} /></View> : undefined}
          />
          <OfferEditor form={form} showErrors={tried} promotion={state.draft.offer?.promotion ?? null} />
          {state.draft.product.status === "published" && (
            <CorrectionRow slug={state.draft.product.slug} sent={correctionSent || state.draft.correctionOpen} />
          )}
        </>
      )}
    </StepFlow>
  );
}

/** Suggest a correction to the product's shared data, or the one already sent (PLAN.md 7.2). */
function CorrectionRow({ slug, sent }: { slug: string; sent: boolean }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const open = () => router.push({ pathname: "/my-shop/products/correct", params: { slug } } as unknown as Href);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={sent ? t("market.correction.change") : undefined}
      onPress={open}
      className={`mt-4 min-h-[64px] flex-row items-center gap-3 rounded-[22px] px-4 py-3 active:opacity-70 ${GLASS_LITE}`}
    >
      <SymbolView
        name={sent ? { ios: "checkmark.bubble", android: "mark_chat_read" } : { ios: "exclamationmark.bubble", android: "feedback" }}
        size={20}
        tintColor={colors.mark}
      />
      <View className="flex-1">
        <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[15px] text-heading">
          {sent ? t("market.correction.sentTitle") : t("market.correction.entryTitle")}
        </Text>
        <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
          {sent ? t("market.correction.sentBody") : t("market.correction.entryBody")}
        </Text>
      </View>
      <SymbolView name={{ ios: "chevron.right", android: "chevron_right" }} size={13} weight="semibold" tintColor={colors.foregroundSubtle} style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }} />
    </Pressable>
  );
}
