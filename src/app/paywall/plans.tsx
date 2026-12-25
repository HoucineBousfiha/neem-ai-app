import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { I18nManager, Platform, Pressable, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { GlassSurface } from "@/components/glass/glass-surface";
import { PaywallFrame, useClosePaywall } from "@/components/paywall/paywall-frame";
import { NeemPlusLockup } from "@/components/brand/neem-plus-lockup";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { PulseDots, Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { alerts } from "@/lib/alerts";
import { showBillingFailure } from "@/lib/billing-alerts";
import { useScreenEvent } from "@/lib/events";
import { openLegalPage } from "@/lib/legal";
import { formatPrice, type PlanId, yearlySaving } from "@/lib/pro-plans";
import { type Plan, usePurchases } from "@/lib/purchases";
import { useThemeColors } from "@/theme/colors";
import { useMotion, usePressScale } from "@/theme/motion";

/**
 * Paywall, step 2: yearly (recommended) or monthly, then subscribe. Plans and prices come from the
 * current RevenueCat offering; in development builds the Test Store simulates the purchase.
 */
export default function PaywallPlans() {
  const { t } = useTranslation();
  const motion = useMotion();
  const colors = useThemeColors();
  const close = useClosePaywall();
  useScreenEvent("paywall_viewed", { step: "plans" });
  const { offer, reloadOffer, purchase, restore } = usePurchases();
  const [choice, setChoice] = useState<PlanId>("yearly");
  const [busy, setBusy] = useState<"purchase" | "restore" | null>(null);

  const yearly = offer.status === "ready" ? offer.yearly : null;
  const monthly = offer.status === "ready" ? offer.monthly : null;
  // Yearly is recommended; fall back to whichever plan the offering has.
  const selected: Plan | null = (choice === "yearly" ? yearly : monthly) ?? yearly ?? monthly;
  const price = (plan: Plan) => formatPrice(plan.price, plan.currency);
  const saving = yearly && monthly ? yearlySaving(yearly.price, monthly.price) : 0;

  const subscribe = async () => {
    if (!selected || busy) return;
    setBusy("purchase");
    try {
      const result = await purchase(selected);
      if (result === "purchased") {
        close();
        alerts.success({ title: t("paywall.welcomeTitle"), message: t("paywall.welcomeBody") });
      } else if (result === "owned") {
        close();
        alerts.info({ title: t("paywall.alreadyPlusTitle"), message: t("paywall.alreadyPlusBody") });
      } else if (result === "pending") {
        alerts.info({ title: t("paywall.pendingTitle"), message: t("paywall.pendingBody") });
      }
    } catch (err) {
      showBillingFailure(t, "purchase", err, () => void restorePurchases());
    } finally {
      setBusy(null);
    }
  };

  const restorePurchases = async () => {
    if (busy) return;
    setBusy("restore");
    try {
      if (await restore()) {
        close();
        alerts.success({ title: t("paywall.restoredTitle"), message: t("paywall.restoredBody") });
      } else {
        alerts.info({ title: t("paywall.nothingToRestoreTitle"), message: t("paywall.nothingToRestoreBody") });
      }
    } catch (err) {
      showBillingFailure(t, "restore", err);
    } finally {
      setBusy(null);
    }
  };

  const link = "font-sans-medium text-on-photo/85 underline";

  return (
    <PaywallFrame
      showBack
      backdrop="sunlit"
      footer={
        <>
          <PrimaryButton
            // "Continue to payment": the purchase is still reviewed and confirmed in the store, so the tap feels safe.
            label={t("paywall.subscribe")}
            onPress={() => void subscribe()}
            loading={busy === "purchase"}
            disabled={!selected || busy === "restore"}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ busy: busy === "restore", disabled: busy !== null }}
            disabled={busy !== null}
            onPress={() => void restorePurchases()}
            className="mt-1 h-10 items-center justify-center"
          >
            {({ pressed }) =>
              busy === "restore" ? (
                <PulseDots />
              ) : (
                <Text
                  maxFontSizeMultiplier={1.3}
                  className="text-left font-sans-medium text-[15px] text-on-photo"
                  style={{ opacity: pressed ? 0.5 : 1 }}
                >
                  {t("paywall.restore")}
                </Text>
              )
            }
          </Pressable>
          <Text maxFontSizeMultiplier={1.3} className="px-2 text-center font-sans text-[11px] leading-[16px] text-on-photo/70">
            {selected &&
              `${selected.id === "yearly" ? t("paywall.renewYearly", { price: price(selected) }) : t("paywall.renewMonthly", { price: price(selected) })} `}
            <Trans
              i18nKey="paywall.legal"
              components={{
                terms: <Text accessibilityRole="link" className={link} onPress={() => openLegalPage("terms")} />,
                privacy: <Text accessibilityRole="link" className={link} onPress={() => openLegalPage("privacy")} />,
              }}
            />
          </Text>
        </>
      }
    >
      {/* The free height is split between this spacer and the band around "Cancel anytime" below. */}
      <View className="flex-1" />
      <View className="items-center">
        <NeemPlusLockup size="sm" tone="onPhoto" />
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={1.2}
          className="mt-3 text-center font-display text-[30px] leading-[37px] text-on-photo"
        >
          {t("paywall.plansTitle")}
        </Text>
      </View>

      <Animated.View entering={motion.rise(80, 20)}>
        <HowItWorks />
      </Animated.View>

      {offer.status === "loading" ? (
        // The two plans on their way, as cards in their places.
        <SkeletonGroup label={t("paywall.loadingPlans")} className="mt-6 gap-4">
          {[0, 1].map((i) => (
            <View key={i} className="rounded-[28px] border-2 border-transparent p-[3px]">
              <GlassSurface radius={24} className="flex-row items-center gap-3.5 px-[18px] py-[18px]">
                <Skeleton width={24} height={24} radius={12} />
                <View className="flex-1 gap-2">
                  <Skeleton width="45%" height={16} radius={8} />
                  <Skeleton width="70%" height={12} radius={6} />
                </View>
                <Skeleton width={64} height={20} radius={10} />
              </GlassSurface>
            </View>
          ))}
        </SkeletonGroup>
      ) : offer.status === "error" ? (
        <GlassSurface radius={24} className="mt-6 items-center px-6 py-7">
          <SymbolView name={{ ios: "wifi.exclamationmark", android: "wifi_off" }} size={22} tintColor={colors.mark} />
          <Text maxFontSizeMultiplier={1.3} className="mt-3 text-center font-sans-semibold text-[16px] text-heading">
            {t("paywall.loadFailedTitle")}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="mt-1 text-center font-sans text-[14px] leading-[20px] text-foreground-muted">
            {t("paywall.loadFailedBody")}
          </Text>
          <Pressable accessibilityRole="button" onPress={reloadOffer} className="mt-3 h-10 items-center justify-center px-4">
            {({ pressed }) => (
              <Text
                maxFontSizeMultiplier={1.3}
                className="text-left font-sans-medium text-[15px] text-mark"
                style={{ opacity: pressed ? 0.5 : 1 }}
              >
                {t("paywall.retry")}
              </Text>
            )}
          </Pressable>
        </GlassSurface>
      ) : (
        <View accessibilityRole="radiogroup" className="mt-6 gap-4">
          {yearly && (
            <Animated.View entering={motion.rise(120, 20)}>
              <PlanCard
                selected={selected?.id === "yearly"}
                onPress={() => setChoice("yearly")}
                name={t("paywall.yearly")}
                hint={t("paywall.yearlyHint", { price: formatPrice(yearly.price / yearly.months, yearly.currency) })}
                price={price(yearly)}
                period={t("paywall.perYear")}
                badge={saving > 0 ? t("paywall.bestValue", { percent: saving }) : undefined}
              />
            </Animated.View>
          )}
          {monthly && (
            <Animated.View entering={motion.rise(200, 20)}>
              <PlanCard
                selected={selected?.id === "monthly"}
                onPress={() => setChoice("monthly")}
                name={t("paywall.monthly")}
                hint={t("paywall.monthlyHint")}
                price={price(monthly)}
                period={t("paywall.perMonth")}
              />
            </Animated.View>
          )}
        </View>
      )}

      {/* Centered in the gap between the plans and Subscribe. */}
      <View className="min-h-[60px] flex-1 flex-row items-center justify-center gap-2">
        <SymbolView name={{ ios: "checkmark.shield", android: "verified_user" }} size={15} tintColor={colors.onPhoto} />
        <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[14px] text-on-photo/85">
          {t("paywall.cancelAnytime")}
        </Text>
      </View>
    </PaywallFrame>
  );
}

// The payment flow, step by step: what happens between choosing a plan and having Plus.
const STEPS: { key: "choose" | "pay" | "unlock"; icon: SymbolViewProps["name"] }[] = [
  { key: "choose", icon: { ios: "hand.tap", android: "touch_app" } },
  { key: "pay", icon: { ios: "lock.shield", android: "verified_user" } },
  { key: "unlock", icon: { ios: "sparkles", android: "auto_awesome" } },
];
// The purchase goes through the platform's store (no trial: PLAN.md).
const STORE = Platform.OS === "ios" ? "App Store" : "Google Play";
const STEP_ICON = 30;

/** "How it works": a small vertical list at the start, one icon and one line per step, straight on the photo. */
function HowItWorks() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  // Letter spacing breaks the joins between Arabic letters, so the label is only tracked in LTR.
  const tracked = I18nManager.isRTL ? "" : "uppercase tracking-[1.6px]";

  return (
    <View className="mt-6 px-1">
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={1.2}
        className={`text-left font-sans-semibold text-[11px] text-on-photo/75 ${tracked}`}
      >
        {t("paywall.howItWorks.title")}
      </Text>
      <View className="mt-2.5 gap-2.5">
        {STEPS.map(({ key, icon }) => (
          <View
            key={key}
            accessible
            accessibilityLabel={`${t(`paywall.howItWorks.steps.${key}.title`, { store: STORE })}. ${t(`paywall.howItWorks.steps.${key}.body`, { store: STORE })}`}
            className="flex-row items-center gap-3"
          >
            <View
              className="items-center justify-center rounded-full border border-on-photo/30 bg-on-photo/10"
              style={{ width: STEP_ICON, height: STEP_ICON }}
            >
              <SymbolView name={icon} size={14} tintColor={colors.onPhoto} />
            </View>
            <View className="flex-1">
              <Text maxFontSizeMultiplier={1.25} className="text-left font-sans-semibold text-[14px] leading-[18px] text-on-photo">
                {t(`paywall.howItWorks.steps.${key}.title`, { store: STORE })}
              </Text>
              <Text maxFontSizeMultiplier={1.25} className="text-left font-sans text-[12px] leading-[16px] text-on-photo/75">
                {t(`paywall.howItWorks.steps.${key}.body`, { store: STORE })}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

/** One plan as a selectable glass card: radio, name and hint at the start, price at the end. */
function PlanCard({
  selected,
  onPress,
  name,
  hint,
  price,
  period,
  badge,
}: {
  selected: boolean;
  onPress: () => void;
  name: string;
  hint: string;
  price: string;
  period: string;
  badge?: string;
}) {
  const colors = useThemeColors();
  const press = usePressScale(0.98);

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={[name, `${price}${period}`, hint, badge].filter(Boolean).join(", ")}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      {() => (
        // Forest ring around the chosen plan, like the appearance previews.
        <Animated.View
          className={`rounded-[28px] border-2 p-[3px] ${selected ? "border-mark" : "border-transparent"}`}
          style={press.style}
        >
          <GlassSurface radius={24} elevated={selected} className="flex-row items-center gap-3.5 px-[18px] py-[18px]">
            <SymbolView
              name={
                selected
                  ? { ios: "checkmark.circle.fill", android: "check_circle" }
                  : { ios: "circle", android: "radio_button_unchecked" }
              }
              size={22}
              tintColor={selected ? colors.mark : colors.foregroundMuted}
            />
            <View className="flex-1">
              <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-semibold text-[17px] text-heading">
                {name}
              </Text>
              <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted">
                {hint}
              </Text>
            </View>
            <View className="items-end">
              <Text maxFontSizeMultiplier={1.2} className="text-left font-display text-[22px] leading-[28px] text-heading">
                {price}
              </Text>
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[12px] text-foreground-muted">
                {period}
              </Text>
            </View>
          </GlassSurface>

          {badge && (
            <View className="absolute -top-[9px] rounded-full bg-brand px-3 py-1" style={{ end: 22 }}>
              <Text maxFontSizeMultiplier={1.1} className="text-left font-sans-semibold text-[11px] text-on-brand">
                {badge}
              </Text>
            </View>
          )}
        </Animated.View>
      )}
    </Pressable>
  );
}
