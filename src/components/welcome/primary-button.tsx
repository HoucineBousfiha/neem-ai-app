import { Pressable, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { PulseDots } from "@/components/skeleton/skeleton";
import { useThemeColors } from "@/theme/colors";
import { usePressScale } from "@/theme/motion";

/**
 * The main button: a solid forest capsule with its words and nothing else. No icon, ever: the label
 * says what happens ("Continue", "Checkout"), and the screen's one filled button is easy to find.
 */
export function PrimaryButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  compact = false,
  tone = "forest",
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  /** Small capsule that hugs its label, for a call to action inside a card. */
  compact?: boolean;
  /** `cream`: a solid cream capsule for dark photo backdrops (the paywall), where forest would sink in. */
  tone?: "forest" | "cream";
}) {
  const colors = useThemeColors();
  const press = usePressScale(0.98);
  const cream = tone === "cream";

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
            className={`${compact ? "h-[42px] px-6" : "h-[52px] px-5"} flex-row items-center justify-center gap-2.5 rounded-full`}
            style={{
              opacity: disabled ? 0.4 : 1,
              backgroundColor: cream ? (pressed ? colors.photoCtaDeep : colors.photoCta) : pressed ? colors.brandDeep : colors.brand,
            }}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={1.2}
              className={`text-left shrink font-sans-semibold ${cream ? "text-on-photo-cta" : "text-on-brand"} ${compact ? "text-[15px]" : "text-[17px]"}`}
            >
              {label}
            </Text>
            {loading && <PulseDots color={cream ? colors.onPhotoCta : colors.onBrand} size={7} />}
          </View>
        </Animated.View>
      )}
    </Pressable>
  );
}
