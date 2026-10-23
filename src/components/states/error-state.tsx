import { Image } from "@/components/app-image";
import { router } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { looksOffline } from "@/lib/api";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

/**
 * offline: the last request got no answer (no connection). error: it answered but something went
 * wrong. notFound: the thing is gone (deleted, someone else's). "auto" picks offline or error.
 */
export type ErrorReason = "auto" | "offline" | "error" | "notFound";

const ICONS: Record<Exclude<ErrorReason, "auto">, SymbolViewProps["name"]> = {
  offline: { ios: "wifi.slash", android: "wifi_off" },
  error: { ios: "arrow.clockwise", android: "refresh" },
  notFound: { ios: "magnifyingglass", android: "search_off" },
};

/**
 * What didn't load, said calmly: an icon in a soft disc, a short title, one line of explanation,
 * then Try again (the forest call to action) and an optional way back. Offline gets its own words
 * and icon. On its own glass card, or `bare` inside a card that already exists (no glass on glass).
 */
export function ErrorState({
  reason = "auto",
  title,
  icon,
  body,
  onRetry,
  retryLabel,
  retryIcon,
  onBack,
  backLabel,
  bare = false,
}: {
  reason?: ErrorReason;
  /** Replaces the reason's default title (not offline's). */
  title?: string;
  /** Replaces the reason's icon (not offline's). */
  icon?: SymbolViewProps["name"];
  /** What failed, in the screen's words; the reason's default text otherwise. */
  body?: string;
  onRetry?: () => void;
  /** The retry button's label and icon, when it does something else (e.g. "Update Neem"). */
  retryLabel?: string;
  retryIcon?: SymbolViewProps["name"];
  onBack?: () => void;
  backLabel?: string;
  bare?: boolean;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const motion = useMotion();
  // Whether the phone looked offline, read once when shown (it stays put while the user decides);
  // an explicit reason always applies as given.
  const [offlineWhenShown] = useState(looksOffline);
  const kind = reason === "auto" ? (offlineWhenShown ? "offline" : "error") : reason;
  const offline = kind === "offline";

  const content = (
    <View accessibilityLiveRegion="polite" className="items-center">
      <View className="h-14 w-14 items-center justify-center rounded-full border border-glass-edge/70 bg-accent/25 dark:border-glass-edge/30 dark:bg-accent/35">
        <SymbolView name={offline ? ICONS.offline : (icon ?? ICONS[kind])} size={22} weight="semibold" tintColor={colors.mark} />
      </View>
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="mt-4 text-center font-display text-[21px] leading-[27px] text-heading">
        {offline ? t("states.offlineTitle") : (title ?? t(`states.${kind}Title`))}
      </Text>
      <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
        {offline ? t("states.offlineBody") : (body ?? t(`states.${kind}Body`))}
      </Text>
      {(onRetry || onBack) && (
        <View className="mt-5 items-center gap-2">
          {onRetry && kind !== "notFound" && <PrimaryButton compact label={retryLabel ?? t("states.retry")} onPress={onRetry} icon={retryIcon ?? { ios: "arrow.clockwise", android: "refresh" }} />}
          {onBack && (
            <Pressable accessibilityRole="button" onPress={onBack} hitSlop={6}>
              {({ pressed }) => (
                <View className={`h-10 justify-center rounded-full px-4 ${GLASS_LITE}`} style={{ opacity: pressed ? 0.6 : 1 }}>
                  <Text maxFontSizeMultiplier={1.3} className="font-sans-medium text-[15px] text-heading">
                    {backLabel ?? t("states.back")}
                  </Text>
                </View>
              )}
            </Pressable>
          )}
        </View>
      )}
    </View>
  );

  if (bare) return <View className="px-6 py-8">{content}</View>;
  return (
    <Animated.View entering={motion.rise(40)}>
      <GlassSurface radius={28} className="px-6 py-8">
        {content}
      </GlassSurface>
    </Animated.View>
  );
}

/**
 * A whole screen that couldn't open: the leaf backdrop, a back button, and the error card in the
 * middle. `onBack` defaults to going back (or Home when there is nothing behind).
 */
export function ErrorScreen(props: Omit<Parameters<typeof ErrorState>[0], "bare">) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const back = props.onBack ?? (() => (router.canGoBack() ? router.back() : router.replace("/home")));

  return (
    <View className="flex-1 bg-canvas">
      <Image
        source={remoteImages.welcomeLeaves(viewport)}
        style={{ position: "absolute", inset: 0, opacity: colors.leavesOpacity }}
        contentFit="cover"
        cachePolicy="memory-disk"
      />
      <View className="px-6" style={{ paddingTop: insets.top + 12 }}>
        <GlassIconButton icon={{ ios: "chevron.left", android: "arrow_back" }} label={props.backLabel ?? t("states.back")} onPress={back} directional />
      </View>
      <View className="flex-1 justify-center px-6" style={{ paddingBottom: insets.bottom + 56 }}>
        <ErrorState {...props} onBack={back} />
      </View>
    </View>
  );
}
