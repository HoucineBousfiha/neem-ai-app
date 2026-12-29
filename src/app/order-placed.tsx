import { type Href, router, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { GlassSurface } from "@/components/glass/glass-surface";
import { PlacedOrders } from "@/components/market/placed-orders";
import { PageBackdrop } from "@/components/page/page-backdrop";
import { PulseDots } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { successHaptic } from "@/lib/haptics";
import { openLegalPage } from "@/lib/legal";
import { retryOrder, usePlacement } from "@/lib/marketplace/checkout";

/**
 * After Place order: the wait while the orders are written (in place, rule 6), then the orders
 * (`PlacedOrders`). Nothing to go back to: the checkout is
 * done (or, if the cart changed meanwhile, the cart shows what).
 */
export default function OrderPlaced() {
  const { t } = useTranslation();
  const { request } = useLocalSearchParams<{ request?: string }>();
  const placement = usePlacement(request);

  useEffect(() => {
    if (placement.status === "placed") successHaptic();
  }, [placement.status]);

  const toCart = () => router.dismissTo("/cart" as Href);
  const toOrders = () => router.replace("/orders" as Href);
  const keepShopping = () => router.dismissTo("/home");

  if (placement.status === "placing") {
    return (
      <Frame>
        <View className="flex-1 items-center justify-center px-8">
          <Animated.View entering={FadeIn.duration(200)} className="w-full">
            <GlassSurface radius={16} className="items-center px-6 py-9">
              <PulseDots size={8} />
              <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="mt-5 text-center font-sans-semibold text-[20px] leading-[26px] text-heading">
                {t("market.placed.placingTitle")}
              </Text>
              <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
                {t("market.placed.placingBody")}
              </Text>
            </GlassSurface>
          </Animated.View>
        </View>
      </Frame>
    );
  }

  if (placement.status === "too_many_waiting" || placement.status === "phone_blocked") {
    const waiting = placement.status === "too_many_waiting";
    return (
      <Frame>
        <View className="flex-1 justify-center px-6">
          <ErrorState
            reason="error"
            icon={waiting ? { ios: "clock", android: "schedule" } : { ios: "phone", android: "call" }}
            title={t(waiting ? "market.placed.waitingTitle" : "market.placed.blockedTitle")}
            body={t(waiting ? "market.placed.waitingBody" : "market.placed.blockedBody")}
            onRetry={waiting ? toOrders : () => openLegalPage("support")}
            retryLabel={t(waiting ? "market.placed.seeOrders" : "market.placed.contact")}
            onBack={toCart}
            backLabel={t("market.placed.backToCart")}
          />
        </View>
      </Frame>
    );
  }

  if (placement.status === "cart_changed" || placement.status === "failed") {
    const changed = placement.status === "cart_changed";
    return (
      <Frame>
        <View className="flex-1 justify-center px-6">
          <ErrorState
            reason={changed ? "error" : placement.offline ? "offline" : "error"}
            icon={changed ? { ios: "cart.badge.questionmark", android: "remove_shopping_cart" } : undefined}
            title={changed ? t("market.placed.changedTitle") : t("market.placed.failedTitle")}
            body={changed ? t("market.placed.changedBody") : t("market.placed.failedBody")}
            onRetry={changed ? toCart : request ? () => retryOrder(request) : toCart}
            retryLabel={changed ? t("market.placed.backToCart") : undefined}
            onBack={changed ? undefined : toCart}
            backLabel={t("market.placed.backToCart")}
          />
        </View>
      </Frame>
    );
  }

  return (
    <Frame>
      <PlacedOrders result={placement.result} onDone={keepShopping} />
    </Frame>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <View className="flex-1 bg-canvas">
      <PageBackdrop />
      {children}
    </View>
  );
}
