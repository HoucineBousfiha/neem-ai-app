import { type Href, router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Text, useWindowDimensions, View } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";
import { CARD_GAP, ProductRail } from "@/components/market/product-card";
import { SectionTitle } from "@/components/market/section-title";
import { ListGroup, ListRow } from "@/components/menu/list-group";
import { WaitingProducts } from "@/components/simulate/waiting-products";
import { WebsiteCode } from "@/components/simulate/website-code";
import { TabScreen } from "@/components/tabs/tab-screen";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useAccount } from "@/lib/account";
import { useCatalog, useFreshOnReturn } from "@/lib/marketplace/catalog";
import { useShownCities } from "@/lib/marketplace/city";
import { openExplore, type SearchResults } from "@/lib/marketplace/explore";
import { usePlus } from "@/lib/purchases";
import { useRequireAccount } from "@/lib/require-account";
import { useStartSimulation } from "@/lib/start-simulation";
import { useToTry } from "@/lib/to-try";
import { useSimulationAllowance } from "@/lib/use-simulation-allowance";

/** TabScreen's side padding: the products run to the screen's edges under it. */
const PAGE_X = 16;

/**
 * Simulate: what makes Neem different from any other shop (PLAN.md 7.15): see a product on oneself
 * before buying it. Scan any product or pick one that can be simulated; one is free every day. What
 * was kept on the website waits here, and a code from it opens its product. Then the saved results,
 * the routine and the assistant.
 */
export default function Simulate() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const { state, refresh } = useAccount();
  const plus = usePlus();
  const requireAccount = useRequireAccount();
  const startSimulation = useStartSimulation();
  const city = useShownCities();
  const signedIn = state.status === "ready";
  const [visits, setVisits] = useState(0);
  useFocusEffect(useCallback(() => setVisits((n) => n + 1), []));
  const allowance = useSimulationAllowance(signedIn, visits);
  const waiting = useToTry(signedIn);
  const productsPath = `/api/marketplace/search?ai=0&sim=1&city=${encodeURIComponent(city)}` as const;
  useFreshOnReturn(productsPath);
  const products = useCatalog<SearchResults>(productsPath);
  const cards = products.state.status === "ready" ? products.state.data.cards.slice(0, 10) : [];
  const railCard = Math.floor((width - PAGE_X - CARD_GAP * 2) / 2.4);
  const withAccount = (href: Href) => () => requireAccount(() => router.push(href));

  const usedUp = allowance?.remaining === 0;
  const today = !allowance
    ? t("seeOnMe.freeEveryDay")
    : allowance.plan === "plus"
      ? t("seeOnMe.leftToday", { remaining: allowance.remaining, limit: allowance.limit })
      : usedUp
        ? `${t("seeOnMe.usedTitle")}. ${t("seeOnMe.usedBody")}`
        : t("seeOnMe.freeToday");

  return (
    <TabScreen title={t("market.simulate.title")} onRefresh={() => Promise.all([refresh(), signedIn ? waiting.refresh() : null, products.refresh()])}>
      <GlassSurface radius={14} className="mt-4 p-4">
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[22px] leading-[28px] tracking-[-0.3px] text-heading">
          {t("seeOnMe.tabTitle")}
        </Text>
        <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-left font-sans text-[15px] leading-[21px] text-foreground-muted">
          {t("seeOnMe.tabBody")}
        </Text>
        <Text maxFontSizeMultiplier={1.3} className={`mt-3 text-left font-sans-semibold text-[14px] leading-[19px] ${usedUp ? "text-heading" : "text-mark"}`}>
          {today}
        </Text>
        <View className="mt-3.5">
          <PrimaryButton label={t("market.simulate.scanCta")} onPress={() => startSimulation()} />
        </View>
      </GlassSurface>

      {waiting.products.length > 0 && (
        <View className="mt-3">
          <WaitingProducts products={waiting.products} onTry={startSimulation} onRemove={(slug) => void waiting.remove(slug)} />
        </View>
      )}

      {cards.length > 0 && (
        <View className="mt-6">
          <SectionTitle action={t("market.home.seeAll")} onAction={() => openExplore({ simulatable: true })}>
            {t("seeOnMe.tryNow")}
          </SectionTitle>
          <View style={{ marginHorizontal: -PAGE_X }}>
            <ProductRail products={cards} cardWidth={railCard} gutter={PAGE_X} />
          </View>
        </View>
      )}

      <View className="mt-6">
        <WebsiteCode onProduct={startSimulation} />
      </View>

      <ListGroup>
        <ListRow icon={{ ios: "clock.arrow.circlepath", android: "history" }} label={t("market.simulate.historyTitle")} hint={t("market.simulate.historyBody")} onPress={withAccount("/history")} />
        <ListRow icon={{ ios: "calendar", android: "calendar_month" }} label={t("market.profile.routine")} hint={t("market.profile.routineHint")} onPress={withAccount("/routine")} />
        <ListRow
          icon={{ ios: "bubble.left.and.text.bubble.right", android: "chat" }}
          label={t("market.home.askTile")}
          hint={t("market.home.askTileBody")}
          onPress={() => requireAccount((account) => router.push(plus || account.isPro ? "/assistant" : "/paywall"))}
        />
      </ListGroup>

      <Text maxFontSizeMultiplier={1.3} className="mt-5 px-2 text-center font-sans text-[12px] leading-[17px] text-foreground-muted">
        {t("market.simulate.disclaimer")}
      </Text>
    </TabScreen>
  );
}
