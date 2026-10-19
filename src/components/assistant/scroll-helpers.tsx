import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable } from "react-native";
import Animated, { FadeInDown, FadeInUp, FadeOut } from "react-native-reanimated";

import { GlassSurface } from "@/components/glass/glass-surface";
import { PulseDots } from "@/components/skeleton/skeleton";
import { useThemeColors } from "@/theme/colors";
import { usePressScale } from "@/theme/motion";

/** Round glass "back to top" button, shown while the user scrolls up through a long conversation. */
export function ScrollTopButton({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const press = usePressScale(0.9);

  return (
    <Animated.View entering={FadeInUp.duration(220)} exiting={FadeOut.duration(160)}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("assistant.scrollTop")}
        onPress={onPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        hitSlop={8}
      >
        <Animated.View style={press.style}>
          <GlassSurface radius={20} style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}>
            <SymbolView name={{ ios: "arrow.up", android: "arrow_upward" }} size={16} weight="semibold" tintColor={colors.heading} />
          </GlassSurface>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

/**
 * Neem is answering while the user reads further up: a glass pill with the typing dots and a down
 * arrow, just above the message field. Tapping it scrolls to the latest message.
 */
export function JumpToLatest({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const press = usePressScale(0.94);

  return (
    <Animated.View entering={FadeInDown.duration(220)} exiting={FadeOut.duration(160)}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("assistant.jumpToLatest")}
        onPress={onPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        hitSlop={6}
      >
        {/* Solid, like Neem's bubbles: it floats over the conversation's text, where glass would blur into it. */}
        <Animated.View
          className="h-10 flex-row items-center gap-2.5 rounded-full border border-glass-edge/60 bg-surface px-4 dark:border-glass-edge/30"
          style={[press.style, { boxShadow: [{ offsetX: 0, offsetY: 8, blurRadius: 20, spreadDistance: -6, color: colors.glassShadow }] }]}
        >
          <PulseDots size={7} />
          <SymbolView name={{ ios: "arrow.down", android: "arrow_downward" }} size={15} weight="bold" tintColor={colors.mark} />
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}
