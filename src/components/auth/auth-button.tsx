import { SymbolView } from "expo-symbols";
import type { ReactNode } from "react";
import { I18nManager, Pressable, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { GlassSurface } from "@/components/glass/glass-surface";
import { useThemeColors } from "@/theme/colors";
import { usePressScale } from "@/theme/motion";
import { PulseDots } from "@/components/skeleton/skeleton";

type Props = {
  label: string;
  icon: ReactNode;
  variant: "brand" | "light";
  onPress: () => void;
  /** Swaps the arrow for a spinner while this option is signing the user in. */
  loading?: boolean;
  disabled?: boolean;
};

/** Sign-in capsule: provider icon at the start, centered label, forward arrow (or spinner) at the end. */
export function AuthButton({ label, icon, variant, onPress, loading = false, disabled = false }: Props) {
  const colors = useThemeColors();
  const brand = variant === "brand";
  const pressScale = usePressScale();

  // Visuals live on an inner View: NativeWind drops a function `style` on Pressable.
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: loading, disabled: disabled || loading }}
      disabled={disabled || loading}
      onPress={onPress}
      onPressIn={pressScale.onPressIn}
      onPressOut={pressScale.onPressOut}
    >
      {({ pressed }) => {
        const content = (
          <>
            <View className="absolute start-[22px] w-[38px] items-center">{icon}</View>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={1.15}
              className={`text-left font-sans text-[16px] ${brand ? "text-on-photo" : "text-on-cta-light"}`}
            >
              {label}
            </Text>
            <View className="absolute end-[21px]">
              {loading ? (
                <PulseDots color={brand ? colors.onPhoto : colors.onCtaLight} size={7} />
              ) : (
                <SymbolView
                  name={{ ios: "arrow.right", android: "arrow_forward" }}
                  weight="light"
                  size={19}
                  tintColor={brand ? colors.onPhoto : colors.onCtaLight}
                  style={{ transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
                />
              )}
            </View>
          </>
        );
        const press = { opacity: pressed ? 0.92 : 1 };

        // Secondary options are cream glass over the photo; the solid forest one stays the primary action.
        if (!brand) {
          return (
            <Animated.View style={pressScale.style}>
              <GlassSurface
                tone="photo"
                radius={29}
                className="h-[58px] flex-row items-center justify-center px-16"
                style={press}
              >
                {content}
              </GlassSurface>
            </Animated.View>
          );
        }

        return (
          <Animated.View style={pressScale.style}>
            <View
              // Get Started's rim is cream/80 (light) and cream/15 (dark) over a plain canvas. Over the
              // dark photo those read as a heavy ring and a missing edge, so the strengths are tuned to look the same here.
              className="h-[58px] flex-row items-center justify-center rounded-full border-2 border-on-brand/35 px-16 dark:border-on-brand/30"
              style={{
                ...press,
                // Matches the welcome screen's Get Started button.
                experimental_backgroundImage: [
                  `radial-gradient(ellipse 55% 60% at 50% 0%, ${colors.ctaForestGlow} 0%, ${colors.ctaForestGlow}00 100%)`,
                  `linear-gradient(180deg, ${colors.ctaForest} 0%, ${colors.ctaForestDeep} 45%, ${colors.ctaForestDeep} 100%)`,
                ].join(", "),
                boxShadow: [
                  { offsetX: 0, offsetY: 12, blurRadius: 24, spreadDistance: -6, color: colors.shadow },
                  { offsetX: 0, offsetY: 1, blurRadius: 0, color: colors.sheen, inset: true },
                ],
              }}
            >
              {content}
            </View>
          </Animated.View>
        );
      }}
    </Pressable>
  );
}
