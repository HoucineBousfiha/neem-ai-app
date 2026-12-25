import { SymbolView } from "expo-symbols";
import { type ComponentProps, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { AccessibilityInfo, I18nManager, PanResponder, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FullWindowOverlay } from "react-native-screens";
import { scheduleOnRN } from "react-native-worklets";

import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { type AlertItem, type AlertKind, dismissAlert, getAlerts, subscribeAlerts } from "@/lib/alerts";
import { alertHaptic } from "@/lib/haptics";
import { type ThemeColors, useThemeColors } from "@/theme/colors";

// The in-app alert (src/lib/alerts.ts): a card that slides down from the top, one at a time.
// On iOS it is drawn in a window of its own above the app, so it shows over full-screen flows and
// sheets too; touches around it reach the screen beneath.

// Native Liquid Glass doesn't render under a parent that starts fully transparent.
const START_OPACITY = 0.03;
// A queued alert waits at most this long for the one showing (which has had time to be seen).
const QUEUED_HOLD = 1800;

type Icon = ComponentProps<typeof SymbolView>["name"];
const ICONS: Record<AlertKind, Icon> = {
  success: { ios: "checkmark", android: "check" },
  error: { ios: "exclamationmark", android: "priority_high" },
  warning: { ios: "exclamationmark.triangle.fill", android: "warning" },
  info: { ios: "info", android: "info" },
};

export const alertHue = (colors: ThemeColors, kind: AlertKind) =>
  ({ success: colors.alertSuccess, error: colors.alertError, warning: colors.alertWarning, info: colors.alertInfo })[kind];

export function AlertHost() {
  const queue = useSyncExternalStore(subscribeAlerts, getAlerts);
  const current = queue[0];
  if (!current) return null;
  const card = <AlertCard key={current.id} item={current} queued={queue.length > 1} />;
  return Platform.OS === "ios" ? (
    <FullWindowOverlay>{card}</FullWindowOverlay>
  ) : (
    <View pointerEvents="box-none" style={styles.layer}>
      {card}
    </View>
  );
}

function AlertCard({ item, queued }: { item: AlertItem; queued: boolean }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const hue = alertHue(colors, item.kind);

  const shown = useSharedValue(0); // 0 hidden above, 1 in place
  const drag = useSharedValue(0); // swipe up, in points (negative)
  const left = useSharedValue(1); // the countdown line, 1 → 0
  const leaving = useSharedValue(false); // closing already (a tap and the timer can both ask)

  const leave = () => {
    if (leaving.get()) return;
    leaving.set(true);
    const close = () => dismissAlert(item.id);
    shown.set(withTiming(0, { duration: 220, easing: Easing.in(Easing.cubic) }, (done) => done && scheduleOnRN(close)));
  };

  // Each showing (a new alert, or the same one shown again): felt, read out, timed afresh.
  const startedAt = useRef(0);
  useEffect(() => {
    leaving.set(false);
    startedAt.current = Date.now();
    if (!item.quiet) alertHaptic(item.kind);
    AccessibilityInfo.announceForAccessibility(item.message ? `${item.title}. ${item.message}` : item.title);
    shown.set(reduce ? withTiming(1, { duration: 180 }) : withSpring(1, { damping: 18, stiffness: 190, mass: 0.9 }));
    left.set(1);
    left.set(withTiming(0, { duration: item.duration, easing: Easing.linear }));
  }, [item.key, item.kind, item.title, item.message, item.duration, item.quiet, reduce, shown, left, leaving]);

  // It leaves when its time is up, sooner when another alert waits.
  useEffect(() => {
    const elapsed = Date.now() - startedAt.current;
    const total = queued ? Math.min(item.duration, Math.max(QUEUED_HOLD, elapsed)) : item.duration;
    const timer = setTimeout(leave, Math.max(0, total - elapsed));
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `leave` only closes this alert
  }, [item.key, item.duration, queued]);

  // Swipe up to put it away; a short pull springs back.
  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_, g) => drag.set(g.dy < 0 ? g.dy : g.dy / 6),
      onPanResponderRelease: (_, g) => {
        if (g.dy < -24 || g.vy < -0.5) leave();
        else drag.set(withSpring(0, { damping: 16, stiffness: 220 }));
      },
      onPanResponderTerminate: () => drag.set(withSpring(0)),
    }),
  );

  const motion = useAnimatedStyle(() => {
    const s = shown.get();
    return {
      opacity: START_OPACITY + (1 - START_OPACITY) * Math.min(1, s * 1.6),
      transform: [{ translateY: (reduce ? 0 : (1 - s) * -(insets.top + 96)) + drag.get() }, { scale: reduce ? 1 : 0.96 + 0.04 * s }],
    };
  });
  // The line runs out toward the reading end: right to left in English, left to right in Arabic.
  const countdown = useAnimatedStyle(() => ({ transform: [{ scaleX: left.get() }] }));

  const act = () => {
    item.action?.onPress();
    leave();
  };

  return (
    <Animated.View
      {...pan.panHandlers}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.wrap, { top: insets.top + 8 }, motion]}
    >
      {/* The denser glass: the alert floats over whatever the screen has at its top. */}
      <GlassSurface
        radius={16}
        style={[styles.card, { boxShadow: [{ offsetX: 0, offsetY: 8, blurRadius: 24, spreadDistance: -4, color: colors.shadow }] }]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={item.message ? `${item.title}. ${item.message}` : item.title}
          accessibilityHint={t("alerts.dismissHint")}
          onPress={leave}
          className="flex-row items-center gap-3 py-3 pe-3 ps-3"
        >
          <View className="h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: `${hue}24` }}>
            <SymbolView name={ICONS[item.kind]} size={item.kind === "warning" ? 16 : 17} weight="bold" tintColor={hue} />
          </View>
          <View className="flex-1">
            <Text numberOfLines={2} className="text-left text-start font-sans-semibold text-[15px] leading-5 text-heading">
              {item.title}
            </Text>
            {item.message ? (
              <Text numberOfLines={3} className="text-left mt-0.5 text-start font-sans text-[13px] leading-[18px] text-foreground-muted">
                {item.message}
              </Text>
            ) : null}
          </View>
          {item.action ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.action.label}
              hitSlop={8}
              onPress={act}
              className={`rounded-full px-3.5 py-2 active:opacity-70 ${GLASS_LITE}`}
            >
              <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-semibold text-[13px]" style={{ color: hue }}>
                {item.action.label}
              </Text>
            </Pressable>
          ) : null}
        </Pressable>
        <View pointerEvents="none" style={styles.track}>
          <Animated.View
            style={[
              styles.line,
              { backgroundColor: hue, transformOrigin: I18nManager.isRTL ? "right" : "left" },
              countdown,
            ]}
          />
        </View>
      </GlassSurface>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, zIndex: 2000, elevation: 2000 },
  wrap: { position: "absolute", left: 16, right: 16, alignItems: "center" },
  card: { width: "100%", maxWidth: 560 },
  track: { position: "absolute", left: 22, right: 22, bottom: 1, height: 2, borderRadius: 1, overflow: "hidden", opacity: 0.55 },
  line: { flex: 1 },
});
