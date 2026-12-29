import { SymbolView } from "expo-symbols";
import { type ComponentProps, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { AccessibilityInfo, PanResponder, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FullWindowOverlay } from "react-native-screens";
import { scheduleOnRN } from "react-native-worklets";

import { type AlertItem, type AlertKind, dismissAlert, getAlerts, subscribeAlerts } from "@/lib/alerts";
import { alertHaptic } from "@/lib/haptics";
import { timeWhenQueued } from "@/shared/alert-time";
import { type ThemeColors, useThemeColors } from "@/theme/colors";

// The in-app alert (src/lib/alerts.ts): a card that slides down from the top, one at a time. A solid
// badge and a pale tint tell its kind at a glance, and the badge's sign tells it without the colour.
// The website's is the same card (website/components/market/notices.tsx).
// On iOS it is drawn in a window of its own above the app, so it shows over full-screen flows and
// sheets too; touches around it reach the screen beneath.

// Once let go, an alert that was held stays at least this long.
const AFTER_HOLD = 1500;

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
  }, [item.key, item.kind, item.title, item.message, item.quiet, reduce, shown, leaving]);

  // It leaves when its time is up, sooner when another alert waits, and never under a finger.
  const [held, setHeld] = useState(false);
  const wasHeld = useRef(false);
  useEffect(() => {
    if (held) {
      wasHeld.current = true;
      return;
    }
    const total = queued ? timeWhenQueued(item.duration, item.action !== undefined) : item.duration;
    const wait = Math.max(wasHeld.current ? AFTER_HOLD : 0, total - (Date.now() - startedAt.current));
    wasHeld.current = false;
    const timer = setTimeout(leave, wait);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `leave` only closes this alert
  }, [item.key, item.duration, queued, held]);

  // Swipe up to put it away; a short pull springs back.
  const [pan] = useState(() => {
    // The pull that started it: counted from zero again once taken, and all there is of a quick flick.
    let first = 0;
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => {
        first = g.dy;
        return Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx);
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => drag.set(g.dy < 0 ? g.dy : g.dy / 6),
      onPanResponderRelease: (_, g) => {
        if (first + g.dy < -20 || g.vy < -0.3) leave();
        else drag.set(withSpring(0, { damping: 16, stiffness: 220 }));
      },
      onPanResponderTerminate: () => drag.set(withSpring(0)),
    });
  });

  const motion = useAnimatedStyle(() => {
    const s = shown.get();
    return {
      opacity: Math.min(1, s * 1.6),
      transform: [{ translateY: (reduce ? 0 : (1 - s) * -(insets.top + 96)) + drag.get() }, { scale: reduce ? 1 : 0.96 + 0.04 * s }],
    };
  });
  const act = () => {
    item.action?.onPress();
    leave();
  };

  // Beside a title alone; under the text when there is more to read, which keeps its whole width.
  const button = item.action ? (
    <Pressable
      accessibilityRole="button"
      hitSlop={6}
      onPress={act}
      className="min-h-10 items-center justify-center rounded-full px-4 py-2 active:opacity-70"
      style={{ backgroundColor: colors.marketCard, borderWidth: 1, borderColor: `${hue}55` }}
    >
      <Text maxFontSizeMultiplier={1.4} className="font-sans-semibold text-[14px] text-heading">
        {item.action.label}
      </Text>
    </Pressable>
  ) : null;

  return (
    <Animated.View
      {...pan.panHandlers}
      onTouchStart={() => setHeld(true)}
      onTouchEnd={() => setHeld(false)}
      onTouchCancel={() => setHeld(false)}
      style={[styles.wrap, { top: insets.top + 8 }, motion]}
    >
      <View
        style={[
          styles.card,
          { backgroundColor: colors.marketCard, borderColor: `${hue}55`, boxShadow: [{ offsetX: 0, offsetY: 8, blurRadius: 24, spreadDistance: -4, color: colors.shadow }] },
        ]}
      >
        <View className={`flex-row gap-3 py-3 pe-1.5 ps-3.5 ${item.message ? "items-start" : "items-center"}`} style={{ backgroundColor: `${hue}14` }}>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" className="h-8 w-8 items-center justify-center rounded-full" style={{ backgroundColor: hue }}>
            <SymbolView name={ICONS[item.kind]} size={item.kind === "warning" ? 15 : 16} weight="bold" tintColor={colors.marketCard} />
          </View>
          <View className="flex-1 items-start gap-2.5">
            <View
              accessible
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              className={`w-full ${item.message ? "pt-1.5" : ""}`}
            >
              <Text numberOfLines={3} className="text-left text-start font-sans-semibold text-[15px] leading-5 text-heading">
                {item.title}
              </Text>
              {item.message ? (
                <Text numberOfLines={5} className="text-left mt-0.5 text-start font-sans text-[14px] leading-5 text-foreground">
                  {item.message}
                </Text>
              ) : null}
            </View>
            {item.message ? button : null}
          </View>
          {item.message ? null : button}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("alerts.close")}
            hitSlop={4}
            onPress={leave}
            className="h-10 w-10 items-center justify-center rounded-full active:opacity-60"
            style={item.message ? { marginTop: -4 } : undefined}
          >
            <SymbolView name={{ ios: "xmark", android: "close" }} size={14} weight="semibold" tintColor={colors.heading} />
          </Pressable>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, zIndex: 2000, elevation: 2000 },
  wrap: { position: "absolute", left: 12, right: 12, alignItems: "center" },
  card: { width: "100%", maxWidth: 560, borderRadius: 16, borderWidth: 1, overflow: "hidden" },
});
