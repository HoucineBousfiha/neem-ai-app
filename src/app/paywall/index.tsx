import { router } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, Text, View } from "react-native";
import Animated, { FadeInDown, useReducedMotion } from "react-native-reanimated";

import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { PaywallFrame, useClosePaywall } from "@/components/paywall/paywall-frame";
import { NeemPlusLockup } from "@/components/brand/neem-plus-lockup";
import type { FaceGeometry } from "@/components/simulation/compare-viewer";
import { FaceThumb } from "@/components/simulation/face-thumb";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

// The welcome faces: 1024×1229 transparent PNGs; hair top and chin as fractions of the height.
const HERO_THUMB = 96;
const heroGeometry = (studio: string): FaceGeometry => ({ aspect: 1229 / 1024, top: 0.11, chin: 0.76, background: studio });

type RowKey = "simulations" | "timeline" | "profiles" | "history" | "compare" | "insights";
/** A cell: a short value from the copy ("text"), a check (included) or a dash (not included). */
type Cell = "text" | "yes" | "no";

// Free vs Neem Plus, row by row; the timeline row is the one the free simulation's locked days lead to.
const ROWS: { key: RowKey; icon: SymbolViewProps["name"]; free: Cell; plus: Cell }[] = [
  { key: "simulations", icon: { ios: "sparkles", android: "auto_awesome" }, free: "text", plus: "text" },
  { key: "timeline", icon: { ios: "calendar", android: "calendar_month" }, free: "text", plus: "text" },
  { key: "profiles", icon: { ios: "face.smiling", android: "face" }, free: "no", plus: "yes" },
  { key: "history", icon: { ios: "clock.arrow.circlepath", android: "history" }, free: "text", plus: "text" },
  { key: "compare", icon: { ios: "rectangle.split.2x1", android: "compare" }, free: "no", plus: "yes" },
  { key: "insights", icon: { ios: "leaf", android: "eco" }, free: "no", plus: "yes" },
];

const FREE_COLUMN = 64;
const PLUS_COLUMN = 76;

/** Paywall, step 1: Free and Neem Plus side by side. Continue leads to the plans. */
export default function PaywallFeatures() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const close = useClosePaywall();

  return (
    <PaywallFrame
      footer={
        <>
          <PrimaryButton label={t("paywall.continue")} onPress={() => router.push("/paywall/plans")} />
          <Pressable accessibilityRole="button" onPress={close} className="mt-1 h-11 items-center justify-center">
            {({ pressed }) => (
              <Text
                maxFontSizeMultiplier={1.3}
                className="font-sans-medium text-[15px] text-foreground-muted"
                style={{ opacity: pressed ? 0.5 : 1 }}
              >
                {t("paywall.later")}
              </Text>
            )}
          </Pressable>
        </>
      }
    >
      {/* Hero: the promise in one picture, today's skin and the simulated day 90. */}
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={t("paywall.heroLabel")}
        className="mt-3 flex-row items-center justify-center gap-3"
      >
        <FaceThumb
          source={{ uri: remoteImages.paywallFace(0, HERO_THUMB / 0.72) }}
          geometry={heroGeometry(colors.studio)}
          size={HERO_THUMB}
          radius={26}
        />
        <View className={`h-9 w-9 items-center justify-center rounded-full ${GLASS_LITE}`}>
          <SymbolView
            name={{ ios: "arrow.right", android: "arrow_forward" }}
            size={15}
            weight="semibold"
            tintColor={colors.mark}
            style={{ transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
          />
        </View>
        <FaceThumb
          source={{ uri: remoteImages.paywallFace(90, HERO_THUMB / 0.72) }}
          geometry={heroGeometry(colors.studio)}
          size={HERO_THUMB}
          radius={26}
        />
      </View>

      <View className="mt-6 items-center">
        <NeemPlusLockup />
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={1.2}
          className="mt-3 text-center font-display text-[30px] leading-[37px] text-heading"
        >
          {t("paywall.title")}
        </Text>
        <Text maxFontSizeMultiplier={1.3} className="mt-2 px-2 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
          {t("paywall.subtitle")}
        </Text>
      </View>

      <Animated.View entering={reduceMotion ? undefined : FadeInDown.delay(120).duration(450)}>
        <GlassSurface radius={26} className="mt-7 px-3 pb-2 pt-3" accessibilityLabel={t("paywall.table.label")}>
          {/* The Plus column, lifted by a sage wash from top to bottom. */}
          <View
            pointerEvents="none"
            className="absolute bottom-2 end-3 top-2 rounded-[18px] bg-accent/25 dark:bg-highlight/60"
            style={{ width: PLUS_COLUMN }}
          />

          <View className="flex-row items-center pb-2">
            <View className="flex-1" />
            <Text
              maxFontSizeMultiplier={1.2}
              className="text-center font-sans-medium text-[13px] text-foreground-muted"
              style={{ width: FREE_COLUMN }}
            >
              {t("paywall.table.free")}
            </Text>
            <Text
              maxFontSizeMultiplier={1.2}
              className="text-center font-display text-[16px] text-heading"
              style={{ width: PLUS_COLUMN }}
            >
              {t("paywall.table.plus")}
            </Text>
          </View>

          {ROWS.map((row) => (
            <View key={row.key}>
              <View className="mx-2 h-px bg-accent/30 dark:bg-glass-edge/40" />
              <View
                accessible
                accessibilityLabel={`${t(`paywall.table.rows.${row.key}.title`)}: ${t("paywall.table.free")} ${cellText(row.key, "free", row.free, t)}, ${t("paywall.table.plus")} ${cellText(row.key, "plus", row.plus, t)}`}
                className="min-h-[52px] flex-row items-center py-2"
              >
                <View className="flex-1 flex-row items-center gap-2.5 ps-1.5">
                  <SymbolView name={row.icon} size={16} tintColor={colors.mark} />
                  <Text maxFontSizeMultiplier={1.25} className="flex-1 text-left font-sans text-[14px] leading-[19px] text-heading">
                    {t(`paywall.table.rows.${row.key}.title`)}
                  </Text>
                </View>
                <TableCell column="free" cell={row.free} text={cellText(row.key, "free", row.free, t)} width={FREE_COLUMN} />
                <TableCell column="plus" cell={row.plus} text={cellText(row.key, "plus", row.plus, t)} width={PLUS_COLUMN} />
              </View>
            </View>
          ))}
        </GlassSurface>
      </Animated.View>
    </PaywallFrame>
  );
}

/** What a cell says, for its text and for screen readers. */
// The rows whose cells are short values rather than a check or a dash.
const VALUES = {
  simulations: { free: "paywall.table.rows.simulations.free", plus: "paywall.table.rows.simulations.plus" },
  timeline: { free: "paywall.table.rows.timeline.free", plus: "paywall.table.rows.timeline.plus" },
  history: { free: "paywall.table.rows.history.free", plus: "paywall.table.rows.history.plus" },
} as const;

function cellText(row: RowKey, column: "free" | "plus", cell: Cell, t: TFunction) {
  if (cell === "text" && row in VALUES) return t(VALUES[row as keyof typeof VALUES][column]);
  return t(cell === "yes" ? "paywall.table.included" : "paywall.table.notIncluded");
}

/** One value of the table: short text (bolder in the Plus column), a check, or a quiet dash. */
function TableCell({ column, cell, text, width }: { column: "free" | "plus"; cell: Cell; text: string; width: number }) {
  const colors = useThemeColors();
  const plus = column === "plus";
  return (
    <View className="items-center justify-center px-1" style={{ width }} importantForAccessibility="no-hide-descendants">
      {cell === "text" ? (
        <Text
          maxFontSizeMultiplier={1.2}
          numberOfLines={2}
          className={`text-center text-[13px] leading-[17px] ${plus ? "font-sans-semibold text-heading" : "font-sans text-foreground-muted"}`}
        >
          {text}
        </Text>
      ) : cell === "yes" ? (
        <SymbolView name={{ ios: "checkmark.circle.fill", android: "check_circle" }} size={20} tintColor={colors.mark} />
      ) : (
        <SymbolView name={{ ios: "minus", android: "remove" }} size={15} tintColor={colors.foregroundMuted} />
      )}
    </View>
  );
}
