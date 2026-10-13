import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Alert, Pressable, Text, View } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";
import { PaywallFrame } from "@/components/paywall/paywall-frame";
import { ProBadge } from "@/components/paywall/pro-badge";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { openLegalPage } from "@/lib/legal";
import { formatPrice, type PlanId, PRO_PLANS, YEARLY_SAVING } from "@/lib/pro-plans";
import { useThemeColors } from "@/theme/colors";

/** Paywall, step 2: yearly (recommended) or monthly, then subscribe. Purchases are mocked for now. */
export default function PaywallPlans() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const [plan, setPlan] = useState<PlanId>("yearly");

  const yearly = formatPrice(PRO_PLANS.yearly.price);
  const yearlyPerMonth = formatPrice(PRO_PLANS.yearly.price / PRO_PLANS.yearly.months);
  const monthly = formatPrice(PRO_PLANS.monthly.price);

  // Until RevenueCat is set up, purchase and restore only say Pro is on its way.
  const comingSoon = () => Alert.alert(t("paywall.soonTitle"), t("paywall.soonBody"));

  const link = "font-sans-medium text-foreground-muted underline";

  return (
    <PaywallFrame
      showBack
      footer={
        <>
          <PrimaryButton label={t("paywall.subscribe")} onPress={comingSoon} />
          <Pressable accessibilityRole="button" onPress={comingSoon} className="mt-1 h-10 items-center justify-center">
            {({ pressed }) => (
              <Text
                maxFontSizeMultiplier={1.3}
                className="font-sans-medium text-[15px] text-brand dark:text-mark"
                style={{ opacity: pressed ? 0.5 : 1 }}
              >
                {t("paywall.restore")}
              </Text>
            )}
          </Pressable>
          <Text maxFontSizeMultiplier={1.3} className="px-2 text-center font-sans text-[11px] leading-[16px] text-foreground-muted">
            {plan === "yearly" ? t("paywall.renewYearly", { price: yearly }) : t("paywall.renewMonthly", { price: monthly })}{" "}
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

      <View accessibilityRole="radiogroup" className="mt-8 gap-4">
        <PlanCard
          selected={plan === "yearly"}
          onPress={() => setPlan("yearly")}
          name={t("paywall.yearly")}
          hint={t("paywall.yearlyHint", { price: yearlyPerMonth })}
          price={yearly}
          period={t("paywall.perYear")}
          badge={t("paywall.bestValue", { percent: YEARLY_SAVING })}
        />
        <PlanCard
          selected={plan === "monthly"}
          onPress={() => setPlan("monthly")}
          name={t("paywall.monthly")}
          hint={t("paywall.monthlyHint")}
          price={monthly}
          period={t("paywall.perMonth")}
        />
      </View>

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
