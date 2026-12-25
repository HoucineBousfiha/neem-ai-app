import type { TFunction } from "i18next";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { Fragment, type ReactNode, useState } from "react";
import { useColorScheme } from "nativewind";
import { useTranslation } from "react-i18next";
import { Image } from "@/components/app-image";
import {
  Alert,
  I18nManager,
  Platform,
  Pressable,
  Switch,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  ZoomIn,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { STEP_PADDING_X } from "@/components/free-simulation/step-header";
import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { formatTime } from "@/components/schedule/format";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { PulseDots, Skeleton, SkeletonGroup, SkeletonText } from "@/components/skeleton/skeleton";
import { ApiError, useApi } from "@/lib/api";
import { enableNotifications, useNotificationPermission } from "@/lib/notifications/push";
import {
  CHOOSABLE_FREQUENCIES,
  DEFAULT_REMINDER_MINUTES,
  type Frequency,
  labelAllowsDaily,
  type LabelDirections,
  reminderKey,
  reminderOf,
  type RoutineConfig,
  type Slot,
  SLOTS,
  validateRoutineConfig,
  WEEKDAYS,
} from "@/lib/routine-schedule";
import { remoteImages } from "@/lib/remote-images";
import { type RoutineProductInput, RoutineSaveTimeout } from "@/lib/routines";
import { useThemeColors } from "@/theme/colors";

import { ProductThumb } from "./product-thumb";
import { ReminderSheet } from "./reminder-sheet";
import { productDetails, WEEK_ORDER } from "./routine-text";

/**
 * The screen's motion, all short and eased, none with Reduce Motion: blocks rise in on open, things
 * that appear or change fade, and sections below glide when one above grows or shrinks.
 */
function useMotion() {
  const reduce = useReducedMotion();
  return {
    rise: (delay: number) =>
      reduce
        ? undefined
        : FadeInDown.delay(delay)
            .duration(420)
            .withInitialValues({ opacity: 0, transform: [{ translateY: 12 }] }),
    fadeIn: reduce ? undefined : FadeIn.duration(220),
    fadeOut: reduce ? undefined : FadeOut.duration(160),
    layout: reduce ? undefined : LinearTransition.duration(220),
    pop: (delay: number) =>
      reduce
        ? undefined
        : ZoomIn.delay(delay)
            .duration(360)
            .withInitialValues({ transform: [{ scale: 0.94 }] }),
  };
}

// How far the settings sheet rises into the header image.
const HEADER_OVERLAP = 36;
// The header photos (design/edit-routine-bg-img.png and its night version edit-routine-dark.png,
// in ImageKit) are 9:16.
const HEADER_PHOTO_ASPECT = 1066 / 600;

/** Sunlit leaves in light mode; at night in dark mode, already dark, so no dimming over it. */
const headerPhoto = (width: number, scheme: string | undefined) =>
  scheme === "dark" ? remoteImages.routineHeaderDark(width) : remoteImages.routineHeader(width);

/** The header photo at the screen's width and its own height, from the top (mirrored in Arabic). */
const headerPhotoStyle = (width: number) =>
  ({
    position: "absolute",
    top: 0,
    left: 0,
    width,
    height: width * HEADER_PHOTO_ASPECT,
    transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined,
  }) as const;

/**
 * Turns on the times of day the product's plan names (and off the others, with their reminders).
 * A newly turned-on time gets a reminder when the routine already had one. Plans that name no
 * time leave the user's choice alone.
 */
function withPlanTimes(config: RoutineConfig, plan: LabelDirections): RoutineConfig {
  const times = plan.times ?? [];
  if (times.length === 0) return config;
  const hadReminder = config.morningReminder !== null || config.eveningReminder !== null;
  const next = { ...config };
  for (const slot of SLOTS) {
    const on = times.includes(slot);
    next[slot] = on;
    if (!on) next[reminderKey(slot)] = null;
    else if (!config[slot] && hadReminder) next[reminderKey(slot)] = DEFAULT_REMINDER_MINUTES[slot];
  }
  return next;
}

type Props = {
  mode: "create" | "edit";
  product: RoutineProductInput;
  /** The photo taken in this flow, shown until product photos are stored. */
  photoUri?: string | null;
  initialConfig: RoutineConfig;
  /** Absent in the free simulation, which goes one way. */
  onBack?: () => void;
  /** Saves the routine; resolves only once the server confirmed it, throws otherwise. */
  onSubmit: (config: RoutineConfig) => Promise<void>;
  /** "Skip for now": leave without a routine. */
  onSkip?: () => void;
  /** Editing: whether the routine is active, and the switch that pauses or resumes it right away. */
  status?: { paused: boolean; busy: boolean; onChange: (active: boolean) => void };
};

/**
 * "Set up your product routine". Below the photo header and the product: a live preview of the
 * week, the times of day (each with its own switch, and the reminder sits on the time it is for),
 * how often, and, when editing, a switch that pauses the routine. Then Confirm or Save. Shared by the free simulation flow, the "set up later" path
 * from My Schedule, and editing a routine. Choices stay on screen until the save is confirmed.
 */
export function RoutineSetupScreen({
  mode,
  product,
  photoUri,
  initialConfig,
  onBack,
  onSubmit,
  onSkip,
  status,
}: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const { width } = useWindowDimensions();
  const { colorScheme } = useColorScheme();
  const motion = useMotion();
  // The product card's height, so it can sit exactly halfway over the sheet's edge.
  const [cardHeight, setCardHeight] = useState(112);
  // A new routine starts on the product's plan, at the times it recommends.
  const [config, setConfig] = useState(() =>
    mode === "create" && initialConfig.frequency === "label" ? withPlanTimes(initialConfig, product.label) : initialConfig,
  );
  // The time of day whose reminder is being set in the bottom sheet, if open.
  const [sheetSlot, setSheetSlot] = useState<Slot | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const api = useApi();
  const { permission, openSettings } = useNotificationPermission();
  const errors = validateRoutineConfig(config);
  const hasReminder = config.morningReminder !== null || config.eveningReminder !== null;
  // Editing saves only real changes; untouched settings leave the button off.
  const dirty = mode === "create" || JSON.stringify(config) !== JSON.stringify(initialConfig);
  const update = (change: Partial<RoutineConfig>) => {
    setConfig((current) => ({ ...current, ...change }));
    setSaveError(null);
  };
  // Following the product applies its times; choosing my schedule starts with every day selected.
  const chooseFrequency = (frequency: Frequency) => {
    setConfig((current) =>
      frequency === "label"
        ? withPlanTimes({ ...current, frequency }, product.label)
        : { ...current, frequency, weekdays: current.weekdays.length > 0 ? current.weekdays : [...WEEKDAYS] },
    );
    setSaveError(null);
  };

  const submit = async () => {
    // One save at a time: double taps never send a second request.
    if (saving || errors.length > 0) return;
    setSaving(true);
    setSaveError(null);
    try {
      // A reminder needs notifications: ask now (once), but save the routine whatever the answer.
      if (config.morningReminder !== null || config.eveningReminder !== null) {
        await enableNotifications(api).catch(() => false);
      }
      await onSubmit(config);
    } catch (err) {
      console.warn("Saving the routine failed:", err);
      setSaveError(
        err instanceof RoutineSaveTimeout
          ? t("routineSetup.saveSlow")
          : err instanceof ApiError && (err.status === 400 || err.status === 422)
            ? t("routineSetup.saveRejected")
            : t("routineSetup.saveFailed"),
      );
      setSaving(false);
    }
    // On success the screen is left by onSubmit's caller, so `saving` stays on until then.
  };

  // Pulled down past the top (iOS bounce), the header photo, its text and the sheet behind the cards
  // are moved back by the same distance, so they stay where they are: only the cards follow the finger.
  // Scrolling up is unchanged (offsets above zero aren't touched).
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });
  const pinned = useAnimatedStyle(() => ({ transform: [{ translateY: Math.min(scrollY.value, 0) }] }));

  return (
    <View className="flex-1 bg-canvas">
      <Animated.ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        {/* Header: back, title and subtitle over the sunlit leaves. Stays put when pulled past the top. */}
        <Animated.View className="overflow-hidden" style={[{ paddingTop: insets.top + 8, paddingBottom: HEADER_OVERLAP + cardHeight / 2 + 24 }, pinned]}>
          <Image
            source={headerPhoto(width, colorScheme)}
            // Its own size from the top, cropped by the header: sized to the header instead, iOS drew
            // only the lower part of the photo once the header grew (the product card measuring itself).
            // Mirrored in Arabic, so the leaves stay on the side away from the text.
            style={headerPhotoStyle(width)}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={200}
          />
          <View style={{ paddingHorizontal: STEP_PADDING_X }}>
            <View className="h-11 flex-row items-center justify-between">
              {onBack ? (
                <GlassIconButton
                  icon={{ ios: "chevron.left", android: "arrow_back" }}
                  label={t("routineSetup.back")}
                  onPress={onBack}
                  directional
                />
              ) : (
                <View />
              )}
              {status && <PauseButton status={status} />}
            </View>
            <Animated.View entering={motion.rise(40)}>
              <Text
                accessibilityRole="header"
                maxFontSizeMultiplier={1.2}
                className="mt-5 text-left font-sans-semibold text-[24px] leading-[31px] text-heading"
                style={{ maxWidth: "85%" }}
              >
                {t(mode === "create" ? "routineSetup.title" : "routineSetup.editTitle")}
              </Text>
              <Text
                maxFontSizeMultiplier={1.3}
                className="mt-2 text-left font-sans text-[16px] leading-[23px] text-foreground-muted"
                style={{ maxWidth: "85%" }}
              >
                {t(mode === "create" ? "routineSetup.subtitle" : "routineSetup.editSubtitle")}
              </Text>
            </Animated.View>
          </View>
        </Animated.View>

        {/* The product card sits on the line between the photo and the sheet: half over each. */}
        <Animated.View
          entering={motion.pop(120)}
          style={{ zIndex: 2, marginHorizontal: STEP_PADDING_X + 12, marginTop: -(HEADER_OVERLAP + cardHeight / 2) }}
          onLayout={(e) => setCardHeight(Math.round(e.nativeEvent.layout.height))}
        >
          <ProductCard product={product} photoUri={photoUri} paused={status?.paused ?? false} />
        </Animated.View>

        {/* The settings sit on a sheet whose rounded top corners overlap the header photo. The sheet is
            its own layer behind the cards: pulled past the top, it stays put with the header, and only
            the cards follow the finger. */}
        <View
          className="gap-4"
          style={{ paddingHorizontal: STEP_PADDING_X, marginTop: -cardHeight / 2, paddingTop: cardHeight / 2 + 16 }}
        >
          <Animated.View pointerEvents="none" className="absolute inset-0 rounded-t-[32px] bg-canvas" style={pinned} />
          {status?.paused && (
            <Animated.View entering={motion.fadeIn} exiting={motion.fadeOut} layout={motion.layout}>
              <Notice
                tone="caution"
                text={t("routineSetup.pausedBanner")}
                action={{ label: t("routineSetup.resumeAction"), onPress: () => status.onChange(true) }}
              />
            </Animated.View>
          )}

          <Animated.View entering={motion.rise(200)} layout={motion.layout}>
            <Section
              icon={{ ios: "sun.horizon", android: "wb_twilight" }}
              title={t("routineSetup.whenTitle")}
              summary={[config.morning && t("routineSetup.morning"), config.evening && t("routineSetup.evening")]
                .filter(Boolean)
                .join(" · ")}
            >
              <View className={`overflow-hidden rounded-[18px] ${GLASS_LITE}`}>
                {SLOTS.map((slot, i) => (
                  <Fragment key={slot}>
                    {i > 0 && <View className="mx-4 h-px bg-accent/30 dark:bg-glass-edge/60" />}
                    <TimeRow
                      slot={slot}
                      on={config[slot]}
                      reminder={reminderOf(config, slot)}
                      onToggle={(on) =>
                        update({
                          [slot]: on,
                          // A time that is turned off takes its reminder with it.
                          ...(!on && { [reminderKey(slot)]: null }),
                        })
                      }
                      onEditReminder={() => setSheetSlot(slot)}
                      onRemoveReminder={() => update({ [reminderKey(slot)]: null })}
                    />
                  </Fragment>
                ))}
              </View>
              {errors.includes("no_time") && <FieldError text={t("routineSetup.errors.no_time")} />}
              {hasReminder && permission === "denied" ? (
                <Notice
                  tone="caution"
                  text={t("routineSetup.notificationsOff")}
                  action={{ label: t("routineSetup.openSettings"), onPress: openSettings }}
                />
              ) : (
                (config.morning || config.evening) && (
                  <Animated.View key={hasReminder ? "reminder" : "bell"} entering={motion.fadeIn}>
                    <Text
                      maxFontSizeMultiplier={1.3}
                      className="mt-2.5 px-1 text-left font-sans text-[13px] leading-[18px] text-foreground-muted"
                    >
                      {t(hasReminder ? "routineSetup.reminderHint" : "routineSetup.bellHint")}
                    </Text>
                  </Animated.View>
                )
              )}
            </Section>
          </Animated.View>

          <Animated.View entering={motion.rise(260)} layout={motion.layout}>
            <Section
              icon={{ ios: "repeat", android: "repeat" }}
              title={t("routineSetup.howOftenTitle")}
              summary={
                config.frequency === "custom"
                  ? WEEK_ORDER.filter((day) => config.weekdays.includes(day))
                      .map((day) => t(`weekdays.short.d${day}`))
                      .join(", ")
                  : t(`schedule.frequency.${config.frequency}`)
              }
            >
              <FrequencyList value={config.frequency} label={product.label} onChange={chooseFrequency} />
              {config.frequency === "custom" && (
                <Animated.View entering={motion.fadeIn} exiting={motion.fadeOut} className="mt-4">
                  <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[15px] text-heading">
                    {t("routineSetup.daysTitle")}
                  </Text>
                  <WeekdayPicker value={config.weekdays} onChange={(weekdays) => update({ weekdays })} />
                  {errors.includes("no_weekdays") && <FieldError text={t("routineSetup.errors.no_weekdays")} />}
                </Animated.View>
              )}
              {/* The notice crossfades when the choice changes what it needs to say. */}
              <Animated.View key={config.frequency} entering={motion.fadeIn}>
                <FrequencyNotice frequency={config.frequency} label={product.label} sample={product.sample} />
              </Animated.View>
            </Section>
          </Animated.View>
        </View>
      </Animated.ScrollView>

      <View style={{ paddingHorizontal: STEP_PADDING_X, paddingBottom: insets.bottom + 8, paddingTop: 8 }}>
        {/* The settings fade out behind the buttons instead of running into them. */}
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: -28,
            left: 0,
            right: 0,
            height: 36,
            experimental_backgroundImage: `linear-gradient(to bottom, ${colors.canvas}00 0%, ${colors.canvas} 100%)`,
          }}
        />
        {saveError && (
          <Text
            accessibilityRole="alert"
            maxFontSizeMultiplier={1.3}
            className="mb-3 text-center font-sans text-[14px] leading-[20px] text-error"
          >
            {saveError}
          </Text>
        )}
        <PrimaryButton
          label={t(mode === "create" ? "routineSetup.confirm" : "routineSetup.save")}
          loading={saving}
          disabled={errors.length > 0 || !dirty}
          onPress={() => void submit()}
        />
        {onSkip && <TextButton label={t("routineSetup.skip")} disabled={saving} onPress={onSkip} />}
      </View>
      {sheetSlot && (
        <ReminderSheet
          slot={sheetSlot}
          initialMinutes={reminderOf(config, sheetSlot) ?? DEFAULT_REMINDER_MINUTES[sheetSlot]}
          canRemove={reminderOf(config, sheetSlot) !== null}
          onDone={(minutes) => {
            // Each time of day has its own reminder.
            update({ [reminderKey(sheetSlot)]: minutes });
            setSheetSlot(null);
          }}
          onRemove={() => {
            update({ [reminderKey(sheetSlot)]: null });
            setSheetSlot(null);
          }}
          onClose={() => setSheetSlot(null)}
        />
      )}
    </View>
  );
}

/**
 * The routine setup screen while its routine or product loads: the same header photo, then the
 * title, product card and settings sections as shaped placeholders, so the screen is in place at once.
 */
export function RoutineSetupSkeleton() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { colorScheme } = useColorScheme();
  const card = 108;

  return (
    <SkeletonGroup label={t("simulationFlow.loading")} className="flex-1 bg-canvas">
      <View className="overflow-hidden" style={{ paddingTop: insets.top + 8, paddingBottom: HEADER_OVERLAP + card / 2 + 24 }}>
        <Image source={headerPhoto(width, colorScheme)} style={headerPhotoStyle(width)} contentFit="cover" cachePolicy="memory-disk" />
        <View style={{ paddingHorizontal: STEP_PADDING_X }}>
          <View className="h-11" />
          <View className="mt-5 gap-3" style={{ maxWidth: "85%" }}>
            <Skeleton width="80%" height={30} radius={12} />
            <SkeletonText lines={2} lineHeight={13} />
          </View>
        </View>
      </View>

      <View style={{ zIndex: 2, marginHorizontal: STEP_PADDING_X + 12, marginTop: -(HEADER_OVERLAP + card / 2) }}>
        <GlassSurface radius={16} className="flex-row items-center gap-4 px-4 py-4">
          <Skeleton width={76} height={76} radius={20} />
          <View className="flex-1 gap-2">
            <Skeleton width="70%" height={18} radius={9} />
            <Skeleton width="45%" height={12} radius={6} />
          </View>
        </GlassSurface>
      </View>

      <View className="gap-4" style={{ paddingHorizontal: STEP_PADDING_X, paddingTop: 16 }}>
        {[2, 3].map((rows, i) => (
          <GlassSurface key={i} radius={16} className="px-4 pb-4 pt-3.5">
            <View className="mb-3.5 flex-row items-center gap-3">
              <Skeleton width={40} height={40} radius={20} />
              <View className="flex-1 gap-2">
                <Skeleton width="50%" height={15} radius={8} />
                <Skeleton width="75%" height={11} radius={6} />
              </View>
            </View>
            <View className="gap-2.5">
              {Array.from({ length: rows }, (_, r) => (
                <Skeleton key={r} height={46} radius={14} />
              ))}
            </View>
          </GlassSurface>
        ))}
      </View>
    </SkeletonGroup>
  );
}

/**
 * Secondary action under the main button: quiet text ("Skip for now"), or an outlined glass
 * capsule (`outlined`, e.g. "Pause routine") so it reads as a button without competing with it.
 */
export function TextButton({
  label,
  onPress,
  disabled = false,
  outlined = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  outlined?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={outlined ? "mt-3" : "mt-1 h-11 items-center justify-center"}
    >
      {({ pressed }) =>
        outlined ? (
          <View
            className={`h-[50px] items-center justify-center rounded-full ${GLASS_LITE}`}
            style={{ opacity: disabled ? 0.45 : pressed ? 0.7 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }}
          >
            <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-semibold text-[16px] text-heading">
              {label}
            </Text>
          </View>
        ) : (
          <Text
            maxFontSizeMultiplier={1.3}
            className="text-left font-sans-medium text-[16px] text-heading"
            style={{ opacity: disabled ? 0.45 : pressed ? 0.6 : 1 }}
          >
            {label}
          </Text>
        )
      }
    </Pressable>
  );
}

/** A settings card: icon, title and the current choice in one line, then its controls. */
function Section({
  icon,
  title,
  summary,
  children,
}: {
  icon: SymbolViewProps["name"];
  title: string;
  summary: string;
  children: ReactNode;
}) {
  const colors = useThemeColors();
  return (
    <GlassSurface radius={16} className="px-4 pb-4 pt-3.5">
      <View className="mb-3.5 flex-row items-center gap-3">
        <View className="h-10 w-10 items-center justify-center rounded-full bg-highlight/80 dark:bg-highlight">
          <SymbolView name={icon} size={19} tintColor={colors.mark} />
        </View>
        <View className="flex-1">
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.3}
            className="text-left font-sans-semibold text-[17px] leading-[22px] text-heading"
          >
            {title}
          </Text>
          {summary !== "" && (
            <Text
              maxFontSizeMultiplier={1.3}
              numberOfLines={1}
              className="text-left font-sans text-[13px] text-foreground-muted"
            >
              {summary}
            </Text>
          )}
        </View>
      </View>
      {children}
    </GlassSurface>
  );
}

function ProductCard({
  product,
  photoUri,
  paused,
}: {
  product: RoutineProductInput;
  photoUri?: string | null;
  paused: boolean;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const motion = useMotion();
  const details = productDetails(product, t);

  return (
    <GlassSurface radius={16} className="px-4 py-4">
      <View className="flex-row items-center gap-4">
        <ProductThumb
          imagePath={product.imagePath}
          photoUri={photoUri}
          // The user's own photo of the product, when it has no public image (signed: cached by its path).
          source={product.photoUrl ? { uri: product.photoUrl, cacheKey: product.photoUrl.split("?")[0] } : null}
          size={76}
          radius={18}
        />
        <View className="flex-1">
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[18px] leading-[23px] text-heading">
            {product.name}
          </Text>
          {details !== "" && (
            <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[14px] text-foreground-muted">
              {details}
            </Text>
          )}
          <View className="mt-2 flex-row flex-wrap gap-1.5">
            {paused && (
              <Animated.View
                entering={motion.pop(0)}
                exiting={motion.fadeOut}
                className="flex-row items-center gap-1 rounded-full bg-warning/15 px-2.5 py-1"
              >
                <SymbolView name={{ ios: "pause.fill", android: "pause" }} size={11} tintColor={colors.warning} />
                <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-semibold text-[12px] text-foreground">
                  {t("schedule.paused")}
                </Text>
              </Animated.View>
            )}
            <View className={`flex-row items-center gap-1.5 rounded-full px-2.5 py-1 ${GLASS_LITE}`}>
              <SymbolView
                name={
                  product.sample
                    ? { ios: "info.circle", android: "info" }
                    : product.label.basis === "label"
                      ? { ios: "checkmark.seal", android: "verified" }
                      : { ios: "sparkles", android: "auto_awesome" }
                }
                size={13}
                tintColor={colors.mark}
              />
              <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[12px] text-mark">
                {product.sample
                  ? t("routineSetup.sample")
                  : product.label.basis === "label"
                    ? t("routineSetup.planFromLabelBadge")
                    : t("routineSetup.planFromAiBadge")}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </GlassSurface>
  );
}

/** The product's plan in a line: "3 days a week · Evening" (days, then the times it names). */
export function labelSummary(label: LabelDirections, t: TFunction) {
  const days = labelAllowsDaily(label)
    ? t("routineSetup.planDaily")
    : label.timesPerWeek <= 1
      ? t("routineSetup.planOnceAWeek")
      : t("routineSetup.planTimesPerWeek", { count: label.timesPerWeek });
  return [days, ...SLOTS.filter((slot) => label.times?.includes(slot)).map((slot) => t(`routineSetup.${slot}`))].join(" · ");
}

function FrequencyList({
  value,
  label,
  onChange,
}: {
  value: Frequency;
  label: LabelDirections;
  onChange: (frequency: Frequency) => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();

  return (
    <View accessibilityRole="radiogroup" className={`overflow-hidden rounded-[18px] ${GLASS_LITE}`}>
      {CHOOSABLE_FREQUENCIES.map((frequency, i) => {
        const selected = frequency === value;
        const caption = frequency === "label" ? labelSummary(label, t) : null;
        return (
          <Fragment key={frequency}>
            {/* Dividers are Views: border-s/e don't flip in Arabic. */}
            {i > 0 && <View className="mx-4 h-px bg-accent/30 dark:bg-glass-edge/60" />}
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => onChange(frequency)}
            >
              {({ pressed }) => (
                <View
                  className="min-h-[56px] flex-row items-center gap-3.5 px-4 py-3"
                  style={{ opacity: pressed ? 0.7 : 1 }}
                >
                  <View
                    className={`h-[22px] w-[22px] items-center justify-center rounded-full border-2 ${
                      selected ? "border-brand bg-brand" : "border-foreground-subtle"
                    }`}
                  >
                    {selected && <View className="h-2 w-2 rounded-full bg-on-brand" />}
                  </View>
                  <View className="flex-1">
                    <Text
                      maxFontSizeMultiplier={1.3}
                      className="text-left font-sans-medium text-[16px] leading-[22px] text-heading"
                    >
                      {t(`routineSetup.frequency.${frequency}`)}
                    </Text>
                    {caption && (
                      <View className="mt-0.5 flex-row items-center gap-1">
                        <SymbolView
                          name={
                            label.basis === "label"
                              ? { ios: "checkmark.seal", android: "verified" }
                              : { ios: "sparkles", android: "auto_awesome" }
                          }
                          size={12}
                          tintColor={colors.mark}
                        />
                        <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[13px] text-mark">
                          {caption}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>
              )}
            </Pressable>
          </Fragment>
        );
      })}
    </View>
  );
}

/** Where the product's plan comes from (the label, or Neem AI), or that a custom schedule is the user's. */
function FrequencyNotice({ frequency, label, sample }: { frequency: Frequency; label: LabelDirections; sample: boolean }) {
  const { t } = useTranslation();
  if (frequency === "custom") return <Notice tone="info" text={t("routineSetup.customNote")} />;
  if (frequency !== "label" || sample) return null;
  return <Notice tone="info" text={t(label.basis === "label" ? "routineSetup.planFromLabel" : "routineSetup.planFromAi")} />;
}

export function Notice({
  tone,
  text,
  action,
}: {
  tone: "caution" | "info";
  text: string;
  /** A link under the text, e.g. "Open Settings". */
  action?: { label: string; onPress: () => void };
}) {
  const colors = useThemeColors();
  return (
    <View
      // With an action, the button has to stay reachable on its own.
      accessible={!action}
      accessibilityRole={tone === "caution" ? "alert" : "text"}
      className={`mt-3 flex-row gap-2.5 rounded-[18px] px-4 py-3 ${tone === "caution" ? "bg-warning/15" : "bg-highlight/70"}`}
    >
      <SymbolView
        name={
          tone === "caution"
            ? { ios: "exclamationmark.triangle", android: "warning" }
            : { ios: "info.circle", android: "info" }
        }
        size={17}
        tintColor={tone === "caution" ? colors.warning : colors.mark}
        style={{ marginTop: 1 }}
      />
      <View className="flex-1">
        <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[14px] leading-[20px] text-foreground">
          {text}
        </Text>
        {action && (
          <Pressable accessibilityRole="button" onPress={action.onPress} hitSlop={8} className="mt-1.5 self-start">
            {({ pressed }) => (
              <Text
                maxFontSizeMultiplier={1.3}
                className="text-left font-sans-semibold text-[14px] text-mark"
                style={{ opacity: pressed ? 0.6 : 1 }}
              >
                {action.label}
              </Text>
            )}
          </Pressable>
        )}
      </View>
    </View>
  );
}

function FieldError({ text }: { text: string }) {
  return (
    <Text
      accessibilityRole="alert"
      maxFontSizeMultiplier={1.3}
      className="mt-2 text-left font-sans text-[14px] text-error"
    >
      {text}
    </Text>
  );
}

function WeekdayPicker({ value, onChange }: { value: number[]; onChange: (weekdays: number[]) => void }) {
  const { t } = useTranslation();
  const toggle = (day: number) =>
    onChange(value.includes(day) ? value.filter((d) => d !== day) : [...value, day].sort((a, b) => a - b));

  return (
    <View className="mt-2.5 flex-row justify-between">
      {WEEK_ORDER.map((day) => {
        const selected = value.includes(day);
        return (
          <Pressable
            key={day}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={t(`weekdays.short.d${day}`)}
            onPress={() => toggle(day)}
            hitSlop={4}
          >
            {({ pressed }) => (
              <View
                className={`h-[42px] w-[42px] items-center justify-center rounded-full ${selected ? "bg-brand" : GLASS_LITE}`}
                style={{ transform: [{ scale: pressed ? 0.94 : 1 }] }}
              >
                <Text
                  maxFontSizeMultiplier={1.2}
                  className={`text-left font-sans-semibold text-[15px] ${selected ? "text-on-brand" : "text-heading"}`}
                >
                  {t(`weekdays.letter.d${day}`)}
                </Text>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const SLOT_ICON: Record<Slot, SymbolViewProps["name"]> = {
  morning: { ios: "sun.max", android: "light_mode" },
  evening: { ios: "moon", android: "dark_mode" },
};

/**
 * One time of day: its switch, and when it's on, its reminder. "Remind me" sets the reminder on
 * this time (morning and evening each have their own); once set, the bell turns it
 * off and the time next to it changes it.
 */
function TimeRow({
  slot,
  on,
  reminder,
  onToggle,
  onEditReminder,
  onRemoveReminder,
}: {
  slot: Slot;
  on: boolean;
  /** Reminder time when this time has the reminder, else null. */
  reminder: number | null;
  onToggle: (on: boolean) => void;
  /** Opens the reminder sheet for this time. */
  onEditReminder: () => void;
  onRemoveReminder: () => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const name = t(`routineSetup.${slot}`);
  const motion = useMotion();

  return (
    <View className="min-h-[60px] px-4 py-2.5">
      <View className="flex-row items-center gap-3">
        <SymbolView name={SLOT_ICON[slot]} size={20} tintColor={on ? colors.mark : colors.foregroundMuted} />
        <Text
          maxFontSizeMultiplier={1.3}
          className={`flex-1 text-left font-sans-semibold text-[16px] ${on ? "text-heading" : "text-foreground-muted"}`}
        >
          {name}
        </Text>
        <BrandSwitch value={on} label={name} onChange={onToggle} />
      </View>
      {on && (
        <Animated.View
          entering={motion.fadeIn}
          exiting={motion.fadeOut}
          className="mt-2 flex-row items-center gap-2 ps-8"
        >
          {reminder === null ? (
            <Animated.View key="off" entering={motion.fadeIn}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${t("routineSetup.remindMe")}, ${name}`}
                onPress={onEditReminder}
                hitSlop={6}
              >
                {({ pressed }) => (
                  <View
                    className="h-8 flex-row items-center gap-1.5 rounded-full border border-mark/40 px-3"
                    style={{ opacity: pressed ? 0.6 : 1 }}
                  >
                    <SymbolView
                      name={{ ios: "bell", android: "notifications_none" }}
                      size={13}
                      tintColor={colors.mark}
                    />
                    <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[13px] text-mark">
                      {t("routineSetup.remindMe")}
                    </Text>
                  </View>
                )}
              </Pressable>
            </Animated.View>
          ) : (
            <Animated.View key="on" entering={motion.pop(0)} className="flex-row items-center gap-2">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("routineSetup.reminderOff")}
                onPress={onRemoveReminder}
                hitSlop={8}
              >
                {({ pressed }) => (
                  <View
                    className="h-8 w-8 items-center justify-center rounded-full bg-brand dark:bg-mark"
                    style={{ opacity: pressed ? 0.7 : 1 }}
                  >
                    <SymbolView
                      name={{ ios: "bell.fill", android: "notifications_active" }}
                      size={14}
                      tintColor={colors.canvas}
                    />
                  </View>
                )}
              </Pressable>
              {/* The time opens the sheet to change it. */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${t("routineSetup.reminderTime")}, ${formatTime(reminder)}`}
                onPress={onEditReminder}
                hitSlop={6}
              >
                {({ pressed }) => (
                  <View
                    className={`h-9 flex-row items-center gap-1.5 rounded-full px-3.5 ${GLASS_LITE}`}
                    style={{ opacity: pressed ? 0.7 : 1 }}
                  >
                    <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-semibold text-[16px] text-heading">
                      {formatTime(reminder)}
                    </Text>
                    <SymbolView
                      name={{ ios: "chevron.down", android: "expand_more" }}
                      size={11}
                      tintColor={colors.foregroundMuted}
                    />
                  </View>
                )}
              </Pressable>
            </Animated.View>
          )}
        </Animated.View>
      )}
    </View>
  );
}

/** The platform switch in the brand green. */
function BrandSwitch({
  value,
  label,
  onChange,
}: {
  value: boolean;
  label: string;
  onChange: (value: boolean) => void;
}) {
  const colors = useThemeColors();
  return (
    <Switch
      accessibilityLabel={label}
      value={value}
      onValueChange={onChange}
      trackColor={{ true: colors.brand, false: undefined }}
      thumbColor={Platform.OS === "android" ? (value ? colors.onBrand : undefined) : undefined}
      ios_backgroundColor={undefined}
    />
  );
}

/**
 * Pause or resume, at the end of the top bar. Pausing first asks, saying what it does (no tasks or
 * reminders from today, history kept), since the word alone doesn't tell; resuming is immediate.
 */
function PauseButton({ status }: { status: NonNullable<Props["status"]> }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const motion = useMotion();
  const { paused, busy, onChange } = status;

  const press = () => {
    if (paused) return onChange(true);
    Alert.alert(t("routineSetup.pauseConfirmTitle"), t("routineSetup.pauseConfirmBody"), [
      { text: t("routineSetup.cancel"), style: "cancel" },
      { text: t("routineSetup.pauseAction"), onPress: () => onChange(false) },
    ]);
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy, disabled: busy }}
      accessibilityHint={paused ? undefined : t("routineSetup.pauseConfirmBody")}
      disabled={busy}
      onPress={press}
      hitSlop={6}
    >
      {({ pressed }) => (
        <GlassSurface
          radius={999}
          className="h-10 flex-row items-center gap-1.5 px-4"
          style={{ opacity: pressed ? 0.75 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] }}
        >
          {busy ? (
            <PulseDots size={4} />
          ) : (
            <SymbolView
              name={paused ? { ios: "play.fill", android: "play_arrow" } : { ios: "pause.fill", android: "pause" }}
              size={13}
              tintColor={colors.mark}
            />
          )}
          <Animated.Text
            key={paused ? "resume" : "pause"}
            entering={motion.fadeIn}
            maxFontSizeMultiplier={1.2}
            className="text-left font-sans-semibold text-[14px] text-heading"
          >
            {t(paused ? "routineSetup.resumeAction" : "routineSetup.pauseAction")}
          </Animated.Text>
        </GlassSurface>
      )}
    </Pressable>
  );
}
