import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { I18nManager, Pressable, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { useThemeColors } from "@/theme/colors";
import { usePressScale } from "@/theme/motion";
import { PulseDots } from "@/components/skeleton/skeleton";

/** Large brand call-to-action: deep green gradient capsule with a forward arrow (or another trailing icon). */
export function PrimaryButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  icon,
  compact = false,
  tone = "forest",
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  /** Replaces the forward arrow, e.g. a viewfinder for "Scan a product". Not mirrored in RTL. */
  icon?: SymbolViewProps["name"];
  /** Small capsule that hugs its label, for a call to action inside a card. */
  compact?: boolean;
  /** `cream`: a solid cream capsule for dark photo backdrops (the paywall), where forest would sink in. */
  tone?: "forest" | "cream";
}) {
  const colors = useThemeColors();
  const press = usePressScale();
  const cream = tone === "cream";
  const ink = cream ? colors.onPhotoCta : colors.onBrand;

  // Visuals live on an inner View: NativeWind drops a function `style` on Pressable.
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: loading, disabled: disabled || loading }}
      disabled={disabled || loading}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      className={compact ? "self-start" : undefined}
    >
      {({ pressed }) => (
        <Animated.View style={press.style}>
          <View
            className={`${compact ? "h-[40px] px-5" : cream ? "h-[54px]" : "h-[50px]"} flex-row items-center justify-center gap-2.5 rounded-full ${cream ? "border border-white/70" : "border-2 border-on-brand/80 dark:border-on-brand/15"}`}
            style={{
              opacity: disabled ? 0.45 : pressed ? 0.94 : 1,
              experimental_backgroundImage: cream
                ? `linear-gradient(180deg, ${colors.photoCta} 0%, ${colors.photoCtaDeep} 100%)`
                : // Forest fill of the sign-in "Continue with Email" button; lighter in light mode.
                  [
                    `radial-gradient(ellipse 55% 60% at 50% 0%, ${colors.ctaForestGlow} 0%, ${colors.ctaForestGlow}00 100%)`,
                    `linear-gradient(180deg, ${colors.ctaForest} 0%, ${colors.ctaForestDeep} 45%, ${colors.ctaForestDeep} 100%)`,
                  ].join(", "),
              boxShadow: [
                { offsetX: 0, offsetY: 12, blurRadius: 24, spreadDistance: -6, color: cream ? colors.glassNightShadow : colors.shadow },
                { offsetX: 0, offsetY: 1, blurRadius: 0, color: colors.sheen, inset: true },
              ],
            }}
          >
            <Text
              maxFontSizeMultiplier={cream ? 1.2 : undefined}
              className={cream ? "font-sans-semibold text-[17px] text-on-photo-cta" : `font-display-medium text-on-brand ${compact ? "text-[16px]" : "text-[19px]"}`}
            >
              {label}
            </Text>
            {loading ? (
              <PulseDots color={ink} size={7} />
            ) : icon ? (
              <SymbolView
                name={icon}
                weight="regular"
                size={19}
                tintColor={ink}
                // Measured: centers the symbol on the capitals of the Playfair label.
                style={{ transform: [{ translateY: 1.2 }] }}
              />
            ) : (
              <SymbolView
                name={{ ios: "arrow.right", android: "arrow_forward" }}
                weight="regular"
                size={compact ? 15 : 18}
                tintColor={ink}
                // Nudged down to the optical middle of Playfair's lowercase letters (the sans label needs less).
                style={{ transform: [{ translateY: cream ? 0.5 : 2.5 }, ...(I18nManager.isRTL ? [{ scaleX: -1 }] : [])] }}
              />
            )}
          </View>
        </Animated.View>
      )}
    </Pressable>
  );
}
