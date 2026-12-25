import { router } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";

import { NeemPlusLockup } from "@/components/brand/neem-plus-lockup";
import { GlassSurface } from "@/components/glass/glass-surface";
import { PaywallFrame, useClosePaywall } from "@/components/paywall/paywall-frame";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useScreenEvent } from "@/lib/events";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

type RowKey = "simulations" | "timeline" | "assistant" | "report" | "compare";
/** A cell: a short value from the copy ("text"), a check (included) or a dash (not included). */
type Cell = "text" | "yes" | "no";

// Free vs Neem Plus, row by row, in the order people weigh them: simulations first, then the full
// timeline (the row the free simulation's locked days lead to), the assistant, the PDF report, and
// compare (listed ahead of its release). Saving isn't a row: every simulation is saved, on both plans.
const ROWS: { key: RowKey; icon: SymbolViewProps["name"]; free: Cell; plus: Cell }[] = [
  { key: "simulations", icon: { ios: "sparkles", android: "auto_awesome" }, free: "text", plus: "text" },
  { key: "timeline", icon: { ios: "calendar", android: "calendar_month" }, free: "text", plus: "text" },
  { key: "assistant", icon: { ios: "bubble.left.and.text.bubble.right", android: "forum" }, free: "no", plus: "yes" },
  { key: "report", icon: { ios: "doc.richtext", android: "picture_as_pdf" }, free: "no", plus: "yes" },
  { key: "compare", icon: { ios: "rectangle.split.2x1", android: "compare" }, free: "no", plus: "yes" },
];

const FREE_COLUMN = 76;
const PLUS_COLUMN = 104;
const TABLE_RADIUS = 26;
const BADGE_OVERHANG = 18;
// Under this height (iPhone SE, mini) rows and the headline tighten so the screen still fits without scrolling.
const COMPACT_HEIGHT = 760;

/** Paywall, step 1: Free and Neem Plus side by side, over the dark leaf photo. Continue leads to the plans. */
export default function PaywallFeatures() {
  const { t } = useTranslation();
  const motion = useMotion();
  const close = useClosePaywall();
  useScreenEvent("paywall_viewed", { step: "features" });
  const compact = useWindowDimensions().height < COMPACT_HEIGHT;
  // Letter spacing breaks the joins between Arabic letters, so tracked labels stay untracked in RTL.
  const tracked = I18nManager.isRTL ? "" : "uppercase tracking-[2px]";

  return (
    <PaywallFrame
      backdrop="night"
      footer={
        <>
          <PrimaryButton tone="cream" label={t("paywall.continue")} onPress={() => router.push("/paywall/plans")} />
          <Pressable accessibilityRole="button" onPress={close} className={`${compact ? "mt-0.5" : "mt-2"} h-11 items-center justify-center`}>
            {({ pressed }) => (
              <Text
                maxFontSizeMultiplier={1.3}
                className="text-left font-sans-medium text-[15px] text-on-photo/85"
                style={{ opacity: pressed ? 0.5 : 1 }}
              >
                {t("paywall.later")}
              </Text>
            )}
          </Pressable>
        </>
      }
    >
      <Animated.View entering={motion.rise(40)} className="items-center pt-1">
        <NeemPlusLockup size="sm" tone="onPhoto" />
        <Text
          maxFontSizeMultiplier={1.2}
          className={`${compact ? "mt-3" : "mt-5"} text-center font-sans-semibold text-[11px] text-on-photo/80 ${tracked}`}
        >
          {t("paywall.eyebrow")}
        </Text>
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={1.15}
          className={`mt-2 text-center font-display text-on-photo ${compact ? "text-[29px] leading-[35px]" : "text-[32px] leading-[39px]"}`}
        >
          {t("paywall.title")}
        </Text>
      </Animated.View>

      {/* The table takes the rest of the height, centered in it. */}
      <View className={`flex-1 justify-center ${compact ? "py-3" : "py-5"}`}>
        <Animated.View entering={motion.rise(140, 20)}>
          <ComparisonTable compact={compact} tracked={tracked} />
        </Animated.View>
      </View>
    </PaywallFrame>
  );
}

/** Free and Plus side by side: smoky liquid glass, with the Plus column lifted as a honey-rimmed pane. */
function ComparisonTable({ compact, tracked }: { compact: boolean; tracked: string }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const motion = useMotion();
  const rowHeight = compact ? 50 : 62;

  return (
    // Room above for the "Most popular" pill, which sits on the top edge of the Plus pane.
    <View className="pt-3">
      <GlassSurface tone="night" radius={TABLE_RADIUS} accessibilityLabel={t("paywall.table.label")}>
        {/* The Plus pane: sunlit sage glass from top to bottom, honey hairline rim and a soft glow. */}
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            end: 0,
            width: PLUS_COLUMN,
            borderRadius: TABLE_RADIUS,
            borderWidth: StyleSheet.hairlineWidth * 3,
            borderColor: colors.plusColumnRim,
            experimental_backgroundImage: `linear-gradient(180deg, ${colors.plusColumnTop} 0%, ${colors.plusColumnBottom} 100%)`,
            boxShadow: [
              { offsetX: 0, offsetY: 0, blurRadius: 22, spreadDistance: -4, color: colors.plusColumnGlow },
              { offsetX: 0, offsetY: 1, blurRadius: 0, color: colors.glassNightSheen, inset: true },
            ],
          }}
        />

        <View className="flex-row items-center" style={{ height: compact ? 48 : 56 }}>
          <Text maxFontSizeMultiplier={1.2} className="flex-1 ps-5 text-left font-sans-medium text-[15px] text-on-photo">
            {t("paywall.table.features")}
          </Text>
          <Text
            maxFontSizeMultiplier={1.2}
            className="text-center font-sans-medium text-[14px] text-on-photo/80"
            style={{ width: FREE_COLUMN }}
          >
            {t("paywall.table.free")}
          </Text>
          <Text
            maxFontSizeMultiplier={1.2}
            className="text-center font-sans-semibold text-[16px] text-on-photo"
            style={{ width: PLUS_COLUMN }}
          >
            {t("paywall.table.plus")}
          </Text>
        </View>

        {ROWS.map((row, i) => (
          <Animated.View key={row.key} entering={motion.stagger(i, 280, 60)}>
            <View className="ms-4 bg-on-photo/15" style={{ height: StyleSheet.hairlineWidth * 2 }} />
            <View
              accessible
              accessibilityLabel={`${t(`paywall.table.rows.${row.key}.title`)}: ${t("paywall.table.free")} ${cellText(row.key, "free", row.free, t)}, ${t("paywall.table.plus")} ${cellText(row.key, "plus", row.plus, t)}`}
              className="flex-row items-center py-1.5"
              style={{ minHeight: rowHeight }}
            >
              <View className="flex-1 flex-row items-center gap-3 ps-5">
                <SymbolView name={row.icon} size={17} tintColor={colors.onPhoto} style={{ opacity: 0.85 }} />
                <Text
                  maxFontSizeMultiplier={1.2}
                  numberOfLines={3}
                  className="flex-1 text-left font-sans text-[13px] leading-[18px] text-on-photo/90"
                >
                  {t(`paywall.table.rows.${row.key}.title`)}
                </Text>
              </View>
              <TableCell column="free" cell={row.free} text={cellText(row.key, "free", row.free, t)} width={FREE_COLUMN} />
              <TableCell column="plus" cell={row.plus} text={cellText(row.key, "plus", row.plus, t)} width={PLUS_COLUMN} />
            </View>
          </Animated.View>
        ))}
      </GlassSurface>

      {/* "Most popular": a honey pill centered on the Plus pane's top edge. */}
      {/* Wider than the pane, so a long label (French, Arabic) can overhang it instead of being cut. */}
      <View pointerEvents="none" className="absolute top-0 items-center" style={{ end: -BADGE_OVERHANG, width: PLUS_COLUMN + BADGE_OVERHANG * 2 }}>
        <View
          className="h-[24px] flex-row items-center rounded-full px-2.5"
          style={{
            experimental_backgroundImage: `linear-gradient(180deg, ${colors.plusBadgeTop} 0%, ${colors.plusBadgeBottom} 100%)`,
            boxShadow: [
              { offsetX: 0, offsetY: 4, blurRadius: 12, spreadDistance: -3, color: colors.glassNightShadow },
              { offsetX: 0, offsetY: 1, blurRadius: 0, color: colors.liquidCrest, inset: true },
            ],
          }}
        >
          <Text
            maxFontSizeMultiplier={1.1}
            numberOfLines={1}
            className={`text-left font-sans-semibold text-[10px] text-plus-deep ${tracked ? "uppercase tracking-[0.8px]" : ""}`}
          >
            {t("paywall.table.mostPopular")}
          </Text>
        </View>
      </View>
    </View>
  );
}

/** What a cell says, for its text and for screen readers. */
// The rows whose cells are short values rather than a check or a dash.
const VALUES = {
  simulations: { free: "paywall.table.rows.simulations.free", plus: "paywall.table.rows.simulations.plus" },
  timeline: { free: "paywall.table.rows.timeline.free", plus: "paywall.table.rows.timeline.plus" },
} as const;

function cellText(row: RowKey, column: "free" | "plus", cell: Cell, t: TFunction) {
  if (cell === "text" && row in VALUES) return t(VALUES[row as keyof typeof VALUES][column]);
  return t(cell === "yes" ? "paywall.table.included" : "paywall.table.notIncluded");
}

/** One value of the table: short text (bolder in the Plus column), a cream check, or a quiet dash. */
function TableCell({ column, cell, text, width }: { column: "free" | "plus"; cell: Cell; text: string; width: number }) {
  const colors = useThemeColors();
  const plus = column === "plus";
  return (
    <View className="items-center justify-center px-1.5" style={{ width }} importantForAccessibility="no-hide-descendants">
      {cell === "text" ? (
        <Text
          maxFontSizeMultiplier={1.2}
          numberOfLines={2}
          className={`text-center leading-[18px] ${plus ? "font-sans-semibold text-[14px] text-on-photo" : "font-sans text-[13px] text-on-photo/80"}`}
        >
          {text}
        </Text>
      ) : cell === "yes" ? (
        // The check is knocked out of the cream disc, so the sage pane shows through it.
        <SymbolView name={{ ios: "checkmark.circle.fill", android: "check_circle" }} size={22} tintColor={colors.onPhoto} />
      ) : (
        <SymbolView name={{ ios: "minus", android: "remove" }} size={15} tintColor={colors.onPhoto} style={{ opacity: 0.6 }} />
      )}
    </View>
  );
}
