import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { I18nManager, Pressable, Text, View } from "react-native";

import { useThemeColors } from "@/theme/colors";
import { PulseDots } from "@/components/skeleton/skeleton";

/** Large brand call-to-action: deep green gradient capsule with a forward arrow (or another trailing icon). */
export function PrimaryButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  icon,
  compact = false,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  /** Replaces the forward arrow, e.g. a viewfinder for "Scan a product". Not mirrored in RTL. */
  icon?: SymbolViewProps["name"];
  /** Small capsule that hugs its label, for a call to action inside a card. */
  compact?: boolean;
}) {
  const colors = useThemeColors();

  // Visuals live on an inner View: NativeWind drops a function `style` on Pressable.
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: loading, disabled: disabled || loading }}
      disabled={disabled || loading}
      onPress={onPress}
      className={compact ? "self-start" : undefined}
    >
      {({ pressed }) => (
        <View
          className={`${compact ? "h-[40px] px-5" : "h-[50px]"} flex-row items-center justify-center gap-2.5 rounded-full border-2 border-on-brand/80 dark:border-on-brand/15`}
          style={{
            transform: [{ scale: pressed ? 0.98 : 1 }],
            opacity: disabled ? 0.45 : pressed ? 0.94 : 1,
            // Forest fill of the sign-in "Continue with Email" button; lighter in light mode.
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
          <Text className={`font-display-medium text-on-brand ${compact ? "text-[16px]" : "text-[19px]"}`}>{label}</Text>
          {loading ? (
            <PulseDots color={colors.onBrand} size={7} />
          ) : icon ? (
            <SymbolView
              name={icon}
              weight="regular"
              size={19}
              tintColor={colors.onBrand}
              // Measured: centers the symbol on the capitals of the Playfair label.
              style={{ transform: [{ translateY: 1.2 }] }}
            />
          ) : (
            <SymbolView
              name={{ ios: "arrow.right", android: "arrow_forward" }}
              weight="regular"
              size={compact ? 15 : 18}
              tintColor={colors.onBrand}
              // Nudged down to the optical middle of Playfair's lowercase letters.
              style={{ transform: [{ translateY: 2.5 }, ...(I18nManager.isRTL ? [{ scaleX: -1 }] : [])] }}
            />
          )}
        </View>
      )}
    </Pressable>
  );
}
