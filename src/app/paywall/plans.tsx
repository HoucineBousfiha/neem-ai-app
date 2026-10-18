import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Alert, Pressable, Text, View } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";
import { PaywallFrame, useClosePaywall } from "@/components/paywall/paywall-frame";
import { ProBadge } from "@/components/paywall/pro-badge";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { PulseDots, Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { openLegalPage } from "@/lib/legal";
import { formatPrice, type PlanId, yearlySaving } from "@/lib/pro-plans";
import { type Plan, usePurchases } from "@/lib/purchases";
import { useThemeColors } from "@/theme/colors";

/**
 * Paywall, step 2: yearly (recommended) or monthly, then subscribe. Plans and prices come from the
 * current RevenueCat offering; in development builds the Test Store simulates the purchase.
 */
export default function PaywallPlans() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const close = useClosePaywall();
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
        Alert.alert(t("paywall.welcomeTitle"), t("paywall.welcomeBody"), [{ text: t("paywall.ok"), onPress: close }]);
      } else if (result === "pending") {
        Alert.alert(t("paywall.pendingTitle"), t("paywall.pendingBody"));
      }
    } catch {
      Alert.alert(t("paywall.purchaseFailedTitle"), t("paywall.purchaseFailedBody"));
    } finally {
      setBusy(null);
    }
  };

  const restorePurchases = async () => {
    if (busy) return;
    setBusy("restore");
    try {
      if (await restore()) {
        Alert.alert(t("paywall.restoredTitle"), t("paywall.restoredBody"), [{ text: t("paywall.ok"), onPress: close }]);
      } else {
        Alert.alert(t("paywall.nothingToRestoreTitle"), t("paywall.nothingToRestoreBody"));
      }
    } catch {
      Alert.alert(t("paywall.restoreFailedTitle"), t("paywall.restoreFailedBody"));
    } finally {
      setBusy(null);
    }
  };

  const link = "font-sans-medium text-foreground-muted underline";

  return (
    <PaywallFrame
      showBack
      footer={
        <>
          <PrimaryButton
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
                  className="font-sans-medium text-[15px] text-brand dark:text-mark"
                  style={{ opacity: pressed ? 0.5 : 1 }}
                >
                  {t("paywall.restore")}
                </Text>
              )
            }
          </Pressable>
          <Text maxFontSizeMultiplier={1.3} className="px-2 text-center font-sans text-[11px] leading-[16px] text-foreground-muted">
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
      <View className="mt-5 items-center">
        <ProBadge />
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={1.2}
          className="mt-3 text-center font-display text-[30px] leading-[37px] text-heading"
        >
          {t("paywall.plansTitle")}
        </Text>
        <Text maxFontSizeMultiplier={1.3} className="mt-2 px-2 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
          {t("paywall.plansSubtitle")}
        </Text>
      </View>

      {offer.status === "loading" ? (
        // The two plans on their way, as cards in their places.
        <SkeletonGroup label={t("paywall.loadingPlans")} className="mt-8 gap-4">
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
        <GlassSurface radius={24} className="mt-8 items-center px-6 py-7">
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
                className="font-sans-medium text-[15px] text-brand dark:text-mark"
                style={{ opacity: pressed ? 0.5 : 1 }}
              >
                {t("paywall.retry")}
              </Text>
            )}
          </Pressable>
        </GlassSurface>
      ) : (
        <View accessibilityRole="radiogroup" className="mt-8 gap-4">
          {yearly && (
            <PlanCard
              selected={selected?.id === "yearly"}
              onPress={() => setChoice("yearly")}
              name={t("paywall.yearly")}
              hint={t("paywall.yearlyHint", { price: formatPrice(yearly.price / yearly.months, yearly.currency) })}
              price={price(yearly)}
              period={t("paywall.perYear")}
              badge={saving > 0 ? t("paywall.bestValue", { percent: saving }) : undefined}
            />
          )}
          {monthly && (
            <PlanCard
              selected={selected?.id === "monthly"}
              onPress={() => setChoice("monthly")}
              name={t("paywall.monthly")}
              hint={t("paywall.monthlyHint")}
              price={price(monthly)}
              period={t("paywall.perMonth")}
            />
          )}
        </View>
      )}

      <View className="mt-5 flex-row items-center justify-center gap-2">
        <SymbolView name={{ ios: "checkmark.shield", android: "verified_user" }} size={15} tintColor={colors.mark} />
        <Text maxFontSizeMultiplier={1.3} className="font-sans-medium text-[14px] text-foreground-muted">
          {t("paywall.cancelAnytime")}
        </Text>
      </View>
    </PaywallFrame>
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

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={[name, `${price}${period}`, hint, badge].filter(Boolean).join(", ")}
      onPress={onPress}
    >
      {({ pressed }) => (
        // Forest ring around the chosen plan, like the appearance previews.
        <View
          className={`rounded-[28px] border-2 p-[3px] ${selected ? "border-mark" : "border-transparent"}`}
          style={{ transform: [{ scale: pressed ? 0.98 : 1 }] }}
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
              <Text maxFontSizeMultiplier={1.2} className="font-display text-[22px] leading-[28px] text-heading">
                {price}
              </Text>
              <Text maxFontSizeMultiplier={1.2} className="font-sans text-[12px] text-foreground-muted">
                {period}
              </Text>
            </View>
          </GlassSurface>

          {badge && (
            <View className="absolute -top-[9px] rounded-full bg-brand px-3 py-1" style={{ end: 22 }}>
              <Text maxFontSizeMultiplier={1.1} className="font-sans-semibold text-[11px] text-on-brand">
                {badge}
              </Text>
            </View>
          )}
        </View>
      )}
    </Pressable>
  );
}
