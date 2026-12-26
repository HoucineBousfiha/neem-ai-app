import { useUser } from "@clerk/expo";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { displayFirstName } from "@/lib/user-name";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

import { NeemSays } from "./message-row";

const SUGGESTIONS = ["shop", "today", "routine", "simulation", "simulate", "order", "report"] as const;

/**
 * A new conversation, kept simple: Neem's welcome as its first message, and a few things to ask
 * on the user's side, as glass chips (not messages) the user sends with a tap.
 */
export function AssistantEmpty({ onAsk }: { onAsk: (text: string) => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const motion = useMotion();
  const { user } = useUser();
  const name = displayFirstName(user);
  // The welcome is written out first; the suggestions follow once it's done.
  const [welcomed, setWelcomed] = useState(false);

  return (
    <View className="gap-4 pt-1">
      <Animated.View entering={motion.rise(40)}>
        <NeemSays text={name ? t("assistant.welcome", { name }) : t("assistant.welcomeNoName")} onTyped={() => setWelcomed(true)} />
      </Animated.View>
      <View className="items-end gap-2">
        {welcomed &&
          SUGGESTIONS.map((key, i) => {
          const label = t(`assistant.suggestions.${key}`);
          return (
            <Animated.View key={key} entering={motion.stagger(i, 120, 70)}>
              <Pressable accessibilityRole="button" accessibilityHint={t("assistant.send")} onPress={() => onAsk(label)}>
                {({ pressed }) => (
                  <View
                    // A chip, not a message: a capsule of clear glass with a faint forest rim, lighter
                    // than Neem's frosted bubble above it.
                    className="h-9 justify-center rounded-full border border-mark/25 bg-glass/30 px-3.5 dark:bg-glass/40"
                    style={{
                      opacity: pressed ? 0.55 : 1,
                      boxShadow: [{ offsetX: 0, offsetY: 1, blurRadius: 0, color: colors.glassSheen, inset: true }],
                    }}
                  >
                    <Text maxFontSizeMultiplier={1.3} numberOfLines={1} className="text-left font-sans-medium text-[14px] text-heading">
                      {label}
                    </Text>
                  </View>
                )}
              </Pressable>
            </Animated.View>
          );
          })}
      </View>
    </View>
  );
}
