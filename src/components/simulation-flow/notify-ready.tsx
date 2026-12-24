import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Linking, Pressable, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, withSpring, withTiming } from "react-native-reanimated";

import { GlassSurface } from "@/components/glass/glass-surface";
import { alerts } from "@/lib/alerts";
import { useApi } from "@/lib/api";
import { enableNotifications } from "@/lib/notifications/push";
import { cancelReadyNotification, requestReadyNotification } from "@/lib/simulation-client";
import { useThemeColors } from "@/theme/colors";
import { usePressScale } from "@/theme/motion";

/**
 * "Notify me when it's ready" for one simulation: a tap turns it on or off at once (instant
 * buttons); the permission prompt and the request run behind it. Refused notifications turn it back
 * off and point to Settings; a failed request undoes the change.
 */
export function useReadyNotification(simulationId: string | null, initiallyOn: boolean) {
  const { t } = useTranslation();
  const api = useApi();
  const [on, setOn] = useState(initiallyOn);
  // The server may report the request after the first render (a relaunch, another device).
  const [seen, setSeen] = useState(initiallyOn);
  if (initiallyOn && !seen) {
    setSeen(true);
    setOn(true);
  }

  const toggle = async () => {
    if (!simulationId) return;
    if (on) {
      setOn(false);
      try {
        await cancelReadyNotification(api, simulationId);
      } catch (err) {
        console.warn("Turning the ready notification off failed:", err);
        setOn(true);
        alerts.error({ id: "notify-ready", title: t("preparing.notifyFailed") });
      }
      return;
    }
    setOn(true);
    try {
      if (!(await enableNotifications(api))) {
        setOn(false);
        alerts.warning({
          title: t("preparing.notifyOffTitle"),
          message: t("preparing.notifyOffBody"),
          action: { label: t("preparing.notifyOpenSettings"), onPress: () => void Linking.openSettings() },
        });
        return;
      }
      await requestReadyNotification(api, simulationId);
    } catch (err) {
      console.warn("Asking for the ready notification failed:", err);
      setOn(false);
      alerts.error({ id: "notify-ready", title: t("preparing.notifyFailed") });
    }
  };

  return { on, toggle };
}

const DISC = 48;
const TRACK_W = 52;
const TRACK_H = 30;
const THUMB = 24;

/**
 * The Notify me capsule on the Preparing screen (design/ai-simulation-screen, concept 2): liquid glass,
 * a bell disc that lights up forest once it's on, the promise in one line, and a switch. The whole
 * capsule is the switch.
 */
export function NotifyCapsule({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const press = usePressScale(0.97);
  const reduceMotion = useReducedMotion();

  // The thumb slides to the end when on (the start is the right in Arabic).
  const travel = (TRACK_W - THUMB - 6) * (I18nManager.isRTL ? -1 : 1);
  const thumb = useAnimatedStyle(() => ({
    transform: [{ translateX: reduceMotion ? (on ? travel : 0) : withSpring(on ? travel : 0, { damping: 16, stiffness: 220 }) }],
  }));
  const fill = useAnimatedStyle(() => ({ opacity: reduceMotion ? (on ? 1 : 0) : withTiming(on ? 1 : 0, { duration: 200 }) }));

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel={`${t("preparing.notifyTitle")}. ${t("preparing.notifyBody")}`}
      onPress={onToggle}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View style={press.style}>
        <GlassSurface radius={999} className="flex-row items-center gap-3.5 py-2.5 pe-4 ps-2.5">
          {/* The bell: clear glass with a forest bell while off, lit forest with a glow once on. */}
          <View
            className="items-center justify-center rounded-full"
            style={{
              width: DISC,
              height: DISC,
              ...(on
                ? {
                    experimental_backgroundImage: `linear-gradient(180deg, ${colors.ctaForestGlow} 0%, ${colors.ctaForest} 55%, ${colors.ctaForestDeep} 100%)`,
                    boxShadow: [
                      { offsetX: 0, offsetY: 0, blurRadius: 18, spreadDistance: 1, color: colors.neonGlow },
                      { offsetX: 0, offsetY: 1, blurRadius: 0, color: colors.liquidCrest, inset: true },
                    ],
                  }
                : {
                    backgroundColor: colors.neonTrack,
                    borderWidth: 1,
                    borderColor: colors.glassRim,
                    boxShadow: [{ offsetX: 0, offsetY: 1, blurRadius: 0, color: colors.glassSheen, inset: true }],
                  }),
            }}
          >
            <SymbolView name={on ? { ios: "bell.fill", android: "notifications_active" } : { ios: "bell", android: "notifications" }} size={20} tintColor={on ? colors.onBrand : colors.mark} />
          </View>

          <View className="flex-1">
            <Text maxFontSizeMultiplier={1.25} className="text-left font-sans-semibold text-[16px] leading-[20px] text-heading">
              {t("preparing.notifyTitle")}
            </Text>
            <Text maxFontSizeMultiplier={1.25} numberOfLines={2} className="mt-0.5 text-left font-sans text-[13px] leading-[17px] text-foreground-muted">
              {on ? t("preparing.notifyOnHint") : t("preparing.notifyBody")}
            </Text>
          </View>

          {/* The switch: a glass track that fills forest, and a cream thumb. */}
          <View
            className="justify-center overflow-hidden rounded-full"
            style={{ width: TRACK_W, height: TRACK_H, backgroundColor: colors.neonTrack, borderWidth: 1, borderColor: colors.glassRim }}
          >
            <Animated.View
              style={[
                {
                  position: "absolute",
                  inset: 0,
                  experimental_backgroundImage: `linear-gradient(180deg, ${colors.ctaForest} 0%, ${colors.ctaForestDeep} 100%)`,
                },
                fill,
              ]}
            />
            <Animated.View
              className="rounded-full"
              style={[
                {
                  width: THUMB,
                  height: THUMB,
                  marginStart: 2,
                  backgroundColor: colors.onBrand,
                  boxShadow: [{ offsetX: 0, offsetY: 2, blurRadius: 5, spreadDistance: -1, color: colors.shadow }],
                },
                thumb,
              ]}
            />
          </View>
        </GlassSurface>
      </Animated.View>
    </Pressable>
  );
}
