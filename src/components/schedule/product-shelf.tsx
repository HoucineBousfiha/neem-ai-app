import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import Animated, { FadeInRight, useReducedMotion } from "react-native-reanimated";

import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { categoryName, WEEK_ORDER } from "@/components/routine/routine-text";
import { reminderOf, type Slot, SLOTS } from "@/lib/routine-schedule";
import { useApi } from "@/lib/api";
import { type Routine, routineForProduct, routineImagePath, routineImageSource, simulationProduct } from "@/lib/routines";
import { listSimulations, type SimulationDto, useImageWidths } from "@/lib/simulation-client";
import { useThemeColors } from "@/theme/colors";

import { formatTime } from "./format";

const SLOT_ICON: Record<Slot, SymbolViewProps["name"]> = {
  morning: { ios: "sun.max", android: "light_mode" },
  evening: { ios: "moon", android: "dark_mode" },
};
const GAP = 14;
// Room inside the scroll view for the cards' shadow: a scroll view clips what overflows it, which
// cut the shadow off into hard edges. The negative margin keeps the section's spacing unchanged.
const SHADOW_ROOM = 22;
// Matches the page's side padding, so the first card lines up with everything above it.
const EDGE = 24;

/**
 * "Your products": a shelf of product cards, not a list, so it never reads as more tasks. Each card
 * leads with the product's photo, then its name and how it's used: times of day, how often, and the
 * reminder. Cards snap as the shelf scrolls sideways; tapping one edits its routine. The shelf ends
 * with a card to add a product (set up the saved simulation's product, or scan a new one).
 */
export function ProductShelf({ routines }: { routines: Routine[] }) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const latest = useLatestSavedSimulation();

  const cardWidth = Math.round(Math.min(280, Math.max(210, width * 0.6)));
  // The latest saved simulation's product, until it has a routine.
  const product = latest ? simulationProduct(latest) : null;
  const canSetUp =
    latest !== null && product !== null && !routines.some((r) => r.simulationId === latest.id) && !routineForProduct(routines, product);

  return (
    <View>
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={1.2}
        className="mb-3 px-1 text-left font-display text-[22px] leading-[28px] text-heading"
      >
        {t("schedule.productsTitle")}
      </Text>
      {/* Full-bleed: the shelf runs to the screen edges and scrolls under them. */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={cardWidth + GAP}
        snapToAlignment="start"
        style={{ marginHorizontal: -EDGE, marginTop: -SHADOW_ROOM / 2, marginBottom: -SHADOW_ROOM }}
        contentContainerStyle={{
          paddingHorizontal: EDGE,
          gap: GAP,
          paddingTop: SHADOW_ROOM / 2,
          paddingBottom: SHADOW_ROOM + 4,
        }}
      >
        {routines.map((routine, i) => (
          <Animated.View key={routine.id} entering={reduceMotion ? undefined : FadeInRight.delay(80 * i).duration(380)}>
            <ProductCard routine={routine} width={cardWidth} />
          </Animated.View>
        ))}
        <AddProductCard
          width={cardWidth}
          label={canSetUp ? t("schedule.setUpFor", { product: product.name }) : t("schedule.addProduct")}
          onPress={() =>
            canSetUp ? router.push({ pathname: "/routine-setup", params: { simulationId: latest.id } }) : router.push("/scan-product")
          }
        />
      </ScrollView>
    </View>
  );
}

/** The newest simulation in History, refreshed whenever the screen comes back into focus. */
function useLatestSavedSimulation() {
  const api = useApi();
  const widths = useImageWidths();
  const [latest, setLatest] = useState<SimulationDto | null>(null);
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      listSimulations(api, "saved", widths)
        .then(([first]) => !cancelled && setLatest(first ?? null))
        .catch((err) => console.warn("Loading the latest simulation failed:", err));
      return () => {
        cancelled = true;
      };
    }, [api, widths.full, widths.thumb]), // eslint-disable-line react-hooks/exhaustive-deps
  );
  return latest;
}

function ProductCard({ routine, width }: { routine: Routine; width: number }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const imagePath = routineImagePath(routine);
  const imageSize = width - 16;
  const image = routineImageSource(routine, imageSize);
  const paused = routine.status === "paused";
  const sample = routine.productId === null && imagePath !== null && !routine.productImagePath;

  const times = SLOTS.filter((slot) => routine[slot]);
  const frequency =
    routine.frequency === "custom"
      ? WEEK_ORDER.filter((day) => routine.weekdays.includes(day))
          .map((day) => t(`weekdays.short.d${day}`))
          .join(", ")
      : t(`schedule.frequency.${routine.frequency}`);
  // Both reminders when there are two: "8:00 AM · 8:00 PM".
  const reminderTimes = SLOTS.map((slot) => reminderOf(routine, slot)).filter((m): m is number => m !== null);
  const noReminder = reminderTimes.length === 0;
  const reminder = noReminder ? t("schedule.reminderOff") : reminderTimes.map(formatTime).join(" · ");
  const details = [routine.productBrand, routine.productCategory && categoryName(routine.productCategory, t)]
    .filter(Boolean)
    .join(" · ");

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        routine.productName,
        details,
        paused ? t("schedule.paused") : null,
        times.map((slot) => t(`schedule.${slot}`)).join(", "),
        frequency,
        noReminder ? reminder : t("schedule.reminderOn", { time: reminder }),
      ]
        .filter(Boolean)
        .join(". ")}
      accessibilityHint={t("schedule.editLabel", { product: routine.productName })}
      onPress={() => router.push({ pathname: "/routine-setup", params: { routineId: routine.id } })}
      // Every card stretches to the shelf's tallest, so they all share one width and height.
      style={{ flex: 1 }}
    >
      {({ pressed }) => (
        <GlassSurface
          radius={26}
          elevated={false}
          style={{
            width,
            flex: 1,
            transform: [{ scale: pressed ? 0.98 : 1 }],
            opacity: paused ? 0.8 : 1,
            // A tighter, softer lift than the default glass shadow, so it fits the shelf's room.
            boxShadow: [{ offsetX: 0, offsetY: 6, blurRadius: 16, spreadDistance: -6, color: colors.glassShadow }],
          }}
        >
          {/* The product photo on a warm studio backdrop (or a drop glyph until there is one). */}
          <View
            className="m-2 items-center justify-center overflow-hidden rounded-[20px]"
            style={{
              height: imageSize,
              experimental_backgroundImage: `radial-gradient(circle at 50% 40%, ${colors.studio} 0%, ${colors.studioDeep} 100%)`,
            }}
          >
            {image ? (
              <Image
                source={image}
                style={{ width: "100%", height: "100%" }}
                contentFit="cover"
                cachePolicy="memory-disk"
                transition={250}
              />
            ) : (
              <SymbolView name={{ ios: "drop", android: "water_drop" }} size={44} tintColor={colors.mark} />
            )}
            <View className="absolute start-2.5 top-2.5 flex-row gap-1.5">
              {paused && <Badge label={t("schedule.paused")} />}
              {sample && <Badge label={t("schedule.sample")} />}
            </View>
            <View className={`absolute end-2.5 top-2.5 h-8 w-8 items-center justify-center rounded-full ${GLASS_LITE}`}>
              <SymbolView
                name={{ ios: "pencil", android: "edit" }}
                size={14}
                weight="semibold"
                tintColor={colors.heading}
              />
            </View>
          </View>

          <View className="flex-1 px-4 pb-4 pt-1.5">
            <Text
              maxFontSizeMultiplier={1.2}
              numberOfLines={2}
              className="text-left font-display text-[19px] leading-[24px] text-heading"
            >
              {routine.productName}
            </Text>
            {details !== "" && (
              <Text
                maxFontSizeMultiplier={1.3}
                numberOfLines={1}
                className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted"
              >
                {details}
              </Text>
            )}

            {/* When it's used: a chip per time of day, pinned to the bottom so every card's rows line up. */}
            <View className="mt-auto flex-row flex-wrap gap-1.5 pt-3">
              {times.map((slot) => (
                <View
                  key={slot}
                  className="h-7 flex-row items-center gap-1 rounded-full bg-highlight/80 px-2.5 dark:bg-highlight"
                >
                  <SymbolView name={SLOT_ICON[slot]} size={12} tintColor={colors.mark} />
                  <Text maxFontSizeMultiplier={1.2} className="font-sans-medium text-[12px] text-heading">
                    {t(`schedule.${slot}`)}
                  </Text>
                </View>
              ))}
            </View>

            <View className="mt-3 gap-1.5">
              <Fact icon={{ ios: "calendar", android: "calendar_month" }} text={frequency} />
              <Fact
                icon={
                  noReminder
                    ? { ios: "bell.slash", android: "notifications_off" }
                    : { ios: "bell", android: "notifications" }
                }
                text={reminder}
                muted={noReminder}
              />
            </View>
          </View>
        </GlassSurface>
      )}
    </Pressable>
  );
}

function Fact({ icon, text, muted = false }: { icon: SymbolViewProps["name"]; text: string; muted?: boolean }) {
  const colors = useThemeColors();
  return (
    <View className="flex-row items-center gap-2">
      <SymbolView name={icon} size={13} tintColor={muted ? colors.foregroundMuted : colors.mark} />
      <Text
        maxFontSizeMultiplier={1.3}
        numberOfLines={1}
        className={`flex-1 text-left font-sans text-[13px] ${muted ? "text-foreground-muted" : "text-foreground"}`}
      >
        {text}
      </Text>
    </View>
  );
}

function Badge({ label }: { label: string }) {
  return (
    <View className={`h-6 justify-center rounded-full px-2.5 ${GLASS_LITE}`}>
      <Text maxFontSizeMultiplier={1.2} className="font-sans-medium text-[11px] text-heading">
        {label}
      </Text>
    </View>
  );
}

/** Dashed glass card at the end of the shelf: the way to add a product. */
function AddProductCard({ width, label, onPress }: { width: number; label: string; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width }}>
      {({ pressed }) => (
        <View
          className="flex-1 items-center justify-center gap-3 rounded-[26px] border-[1.5px] border-dashed border-mark/40 bg-glass/30 px-6 dark:bg-glass/5"
          style={{ minHeight: 220, transform: [{ scale: pressed ? 0.98 : 1 }] }}
        >
          <View className={`h-14 w-14 items-center justify-center rounded-full ${GLASS_LITE}`}>
            <SymbolView name={{ ios: "plus", android: "add" }} size={22} weight="semibold" tintColor={colors.mark} />
          </View>
          <Text
            maxFontSizeMultiplier={1.2}
            className="text-center font-sans-semibold text-[15px] leading-[20px] text-heading"
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}
