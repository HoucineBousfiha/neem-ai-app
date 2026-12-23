import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, View } from "react-native";
import Animated, { interpolate, useAnimatedStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassSurface } from "@/components/glass/glass-surface";
import { usePlus } from "@/lib/purchases";
import { useRequireAccount } from "@/lib/require-account";
import { tabBarAway } from "@/lib/tab-bar-scroll";
import { useKeyboardHeight } from "@/lib/use-keyboard-height";
import { useThemeColors } from "@/theme/colors";
import { usePressScale } from "@/theme/motion";

import { ANDROID_BAR_HEIGHT, ANDROID_BAR_OFFSET, NEEM_PLUS_BUTTON_LIFT, NEEM_PLUS_BUTTON_SIZE, TAB_BAR_DROP } from "./tab-bar-space";

// The forest core inside the glass ring.
const CORE = NEEM_PLUS_BUTTON_SIZE - 12;

/**
 * Neem Plus, the assistant becoming a shopping companion (PLAN.md 7.2): a forest core in a round
 * Liquid Glass ring floating just above the tab bar's end (the start in Arabic), on every tab. It
 * opens the assistant for Neem Plus, the plans for Neem Free, and sign-in first for a guest (then
 * goes on). It steps aside while the keyboard is up, and on Android drops into the bar's row while
 * the bar slides away on scroll (src/lib/tab-bar-scroll.ts). Tab screens keep room for it at their end.
 */
export function NeemPlusButton() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const press = usePressScale(0.9);
  const keyboard = useKeyboardHeight();
  const plus = usePlus();
  const requireAccount = useRequireAccount();
  const hidden = useAnimatedStyle(() => {
    const away = interpolate(keyboard.get(), [0, 60], [0, 1], "clamp");
    // When the tab bar steps aside, the button settles into the row it leaves.
    return { opacity: 1 - away, transform: [{ translateY: away * 24 + tabBarAway.get() * TAB_BAR_DROP }] };
  });
  // iOS: above the native bar (the window's safe area doesn't count it). Android: above the glass bar.
  const bottom = Platform.OS === "ios" ? insets.bottom + NEEM_PLUS_BUTTON_LIFT : insets.bottom + ANDROID_BAR_OFFSET + ANDROID_BAR_HEIGHT + 12;

  // Neem Free goes to the plans; the assistant itself does the same if Plus ended meanwhile.
  const open = () => requireAccount((account) => router.push(plus || account.isPro ? "/assistant" : "/paywall"));

  return (
    <Animated.View pointerEvents="box-none" className="absolute" style={[{ end: 16, bottom }, hidden]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("tabs.neemPlus")}
        onPress={open}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        hitSlop={6}
      >
        <Animated.View style={press.style}>
          <GlassSurface
            radius={NEEM_PLUS_BUTTON_SIZE / 2}
            style={{
              width: NEEM_PLUS_BUTTON_SIZE,
              height: NEEM_PLUS_BUTTON_SIZE,
              alignItems: "center",
              justifyContent: "center",
              boxShadow: [{ offsetX: 0, offsetY: 10, blurRadius: 24, spreadDistance: -6, color: colors.shadow }],
            }}
          >
            <View
              className="items-center justify-center rounded-full"
              style={{
                width: CORE,
                height: CORE,
                experimental_backgroundImage: [
                  `radial-gradient(ellipse 60% 55% at 50% 0%, ${colors.ctaForestGlow} 0%, ${colors.ctaForestGlow}00 100%)`,
                  `linear-gradient(180deg, ${colors.ctaForest} 0%, ${colors.ctaForestDeep} 100%)`,
                ].join(", "),
                boxShadow: [{ offsetX: 0, offsetY: 1, blurRadius: 0, color: colors.sheen, inset: true }],
              }}
            >
              <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={23} weight="semibold" tintColor={colors.onBrand} />
            </View>
          </GlassSurface>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}
