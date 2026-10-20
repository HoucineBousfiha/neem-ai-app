import { router, usePathname } from "expo-router";
import { useEffect } from "react";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import Animated, { interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassSurface } from "@/components/glass/glass-surface";
import { useKeyboardHeight } from "@/lib/use-keyboard-height";
import { useThemeColors } from "@/theme/colors";
import { SOFT_SPRING, usePressScale } from "@/theme/motion";

import { ASSISTANT_NOTE_SPACE, SCAN_BUTTON_LIFT, SCAN_BUTTON_SIZE } from "./tab-bar-space";

// The forest core inside the glass ring.
const CORE = SCAN_BUTTON_SIZE - 12;

/**
 * Scan, the app's main action, set apart from the places in the tab bar: a forest core in a round
 * Liquid Glass ring with a soft green glow, floating just above the native bar's end (the start in
 * Arabic). It slides the camera up over whichever tab is open,
 * and steps aside while the keyboard is up. On the Assistant tab it shares its line with the
 * message field, which narrows to make room for it, and both rise over the disclaimer beneath.
 */
export function FloatingScanButton() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const press = usePressScale(0.9);
  const keyboard = useKeyboardHeight();
  const reduceMotion = useReducedMotion();
  const onAssistant = usePathname() === "/assistant";
  const rise = useSharedValue(0);
  useEffect(() => {
    const to = onAssistant ? ASSISTANT_NOTE_SPACE : 0;
    rise.set(reduceMotion ? to : withSpring(to, SOFT_SPRING));
  }, [onAssistant, reduceMotion, rise]);
  const hidden = useAnimatedStyle(() => {
    const away = interpolate(keyboard.get(), [0, 60], [0, 1], "clamp");
    return { opacity: 1 - away, transform: [{ translateY: away * 24 - rise.get() }] };
  });

  return (
    <Animated.View
      pointerEvents="box-none"
      className="absolute"
      style={[{ end: 16, bottom: insets.bottom + SCAN_BUTTON_LIFT }, hidden]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("tabs.scan")}
        onPress={() => router.push("/scan-product")}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        hitSlop={6}
      >
        <Animated.View style={press.style}>
          {/* A glass ring holding a forest core: the app's primary action, still light and glassy. */}
          <GlassSurface
            radius={SCAN_BUTTON_SIZE / 2}
            style={{
              width: SCAN_BUTTON_SIZE,
              height: SCAN_BUTTON_SIZE,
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
              <SymbolView name={{ ios: "barcode.viewfinder", android: "barcode_scanner" }} size={23} weight="semibold" tintColor={colors.onBrand} />
            </View>
          </GlassSurface>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}
