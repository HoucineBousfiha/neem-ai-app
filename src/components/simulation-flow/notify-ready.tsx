import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Linking, Pressable, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { GlassSurface } from "@/components/glass/glass-surface";
import { useApi } from "@/lib/api";
import { enableNotifications } from "@/lib/notifications/push";
import { requestReadyNotification } from "@/lib/simulation-client";
import { useThemeColors } from "@/theme/colors";
import { useMotion, usePressScale } from "@/theme/motion";

/**
 * "Notify me when it's ready" on the preparing screen: one tap and it's on (instant buttons); the
 * system permission prompt and the request run behind it. Refused notifications turn it back off
 * and point to Settings. The choice lives on the simulation, so it survives leaving the screen.
 */
export function NotifyReady({ simulationId, initiallyOn }: { simulationId: string; initiallyOn: boolean }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const api = useApi();
  const motion = useMotion();
  const press = usePressScale();
  const [on, setOn] = useState(initiallyOn);

  const turnOn = async () => {
    if (on) return;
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
      onPress={() => void turnOn()}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View style={press.style}>
        <GlassSurface radius={22} className="flex-row items-center gap-3 px-4 py-3.5">
          <View className={`h-9 w-9 items-center justify-center rounded-full ${on ? "bg-brand" : "bg-accent/25 dark:bg-accent/40"}`}>
            <SymbolView name={on ? { ios: "bell.fill", android: "notifications_active" } : { ios: "bell", android: "notifications" }} size={17} tintColor={on ? colors.onBrand : colors.mark} />
          </View>
          {/* Re-keyed so the new state fades in. */}
          <Animated.View key={on ? "on" : "off"} entering={motion.fadeIn} className="flex-1">
            <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-semibold text-[15px] text-heading">
              {t(on ? "preparing.notifyOn" : "preparing.notifyMe")}
            </Text>
            <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
              {t(on ? "preparing.notifyOnHint" : "preparing.notifyHint")}
            </Text>
          </Animated.View>
          {on && (
            <Animated.View entering={motion.pop()}>
              <SymbolView name={{ ios: "checkmark.circle.fill", android: "check_circle" }} size={22} tintColor={colors.mark} />
            </Animated.View>
          )}
        </GlassSurface>
      </Animated.View>
    </Pressable>
  );
}
