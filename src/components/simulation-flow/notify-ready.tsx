import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Linking, Pressable, View } from "react-native";
import Animated from "react-native-reanimated";

import { GlassSurface } from "@/components/glass/glass-surface";
import { useApi } from "@/lib/api";
import { enableNotifications } from "@/lib/notifications/push";
import { cancelReadyNotification, requestReadyNotification } from "@/lib/simulation-client";
import { useThemeColors } from "@/theme/colors";
import { useMotion, usePressScale } from "@/theme/motion";

const SIZE = 50;

/**
 * "Notify me when it's ready", as a round bell on the preparing screen: glass with an outlined bell
 * while off, forest with a filled bell once on, so the state reads at a glance. A tap turns it on
 * or off at once (instant buttons); the permission prompt and the request run behind it. Refused
 * notifications turn it back off and point to Settings. `onChange` reports the state shown.
 */
export function NotifyReady({
  simulationId,
  initiallyOn,
  onChange,
}: {
  simulationId: string;
  initiallyOn: boolean;
  onChange?: (on: boolean) => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const api = useApi();
  const motion = useMotion();
  const press = usePressScale(0.92);
  const [on, setOnState] = useState(initiallyOn);
  const setOn = (next: boolean) => {
    setOnState(next);
    onChange?.(next);
  };

  const toggle = async () => {
    if (on) {
      setOn(false);
      try {
        await cancelReadyNotification(api, simulationId);
      } catch (err) {
        console.warn("Turning the ready notification off failed:", err);
        setOn(true);
        Alert.alert(t("preparing.notifyFailed"));
      }
      return;
    }
    setOn(true);
    try {
      if (!(await enableNotifications(api))) {
        setOn(false);
        Alert.alert(t("preparing.notifyOffTitle"), t("preparing.notifyOffBody"), [
          { text: t("preparing.notifyNotNow"), style: "cancel" },
          { text: t("preparing.notifyOpenSettings"), onPress: () => void Linking.openSettings() },
        ]);
        return;
      }
      await requestReadyNotification(api, simulationId);
    } catch (err) {
      console.warn("Asking for the ready notification failed:", err);
      setOn(false);
      Alert.alert(t("preparing.notifyFailed"));
    }
  };

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel={t("preparing.notifyMe")}
      onPress={() => void toggle()}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      hitSlop={6}
    >
      <Animated.View style={press.style}>
        {on ? (
          // On: the forest of the app's call to action, with a sheen and a soft lift.
          <Animated.View
            key="on"
            entering={motion.pop()}
            className="items-center justify-center rounded-full"
            style={{
              width: SIZE,
              height: SIZE,
              experimental_backgroundImage: `linear-gradient(180deg, ${colors.ctaForest} 0%, ${colors.ctaForestDeep} 100%)`,
              boxShadow: [
                { offsetX: 0, offsetY: 8, blurRadius: 18, spreadDistance: -6, color: colors.shadow },
                { offsetX: 0, offsetY: 1, blurRadius: 0, color: colors.sheen, inset: true },
              ],
            }}
          >
            <SymbolView name={{ ios: "bell.fill", android: "notifications_active" }} size={20} tintColor={colors.onBrand} />
          </Animated.View>
        ) : (
          <GlassSurface radius={SIZE / 2} style={{ width: SIZE, height: SIZE }}>
            <View className="flex-1 items-center justify-center">
              <SymbolView name={{ ios: "bell", android: "notifications" }} size={20} tintColor={colors.mark} />
            </View>
          </GlassSurface>
        )}
      </Animated.View>
    </Pressable>
  );
}
