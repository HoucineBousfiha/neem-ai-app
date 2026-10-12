import { Pressable, View } from "react-native";

import { useThemeColors } from "@/theme/colors";

const SIZE = 92;
const INNER = 76;

/** The camera's capture button: a forest disc inside a thin forest ring, like the brand CTA. */
export function ShutterButton({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
    >
      {({ pressed }) => (
        <View
          className="items-center justify-center rounded-full border-[3px] border-brand dark:border-mark/70"
          style={{ width: SIZE, height: SIZE, opacity: disabled ? 0.45 : 1 }}
        >
          <View
            style={{
              width: INNER,
              height: INNER,
              borderRadius: INNER / 2,
              transform: [{ scale: pressed ? 0.92 : 1 }],
              experimental_backgroundImage: [
                `radial-gradient(ellipse 60% 55% at 50% 0%, ${colors.ctaForestGlow} 0%, ${colors.ctaForestGlow}00 100%)`,
                `linear-gradient(180deg, ${colors.ctaForest} 0%, ${colors.ctaForestDeep} 70%)`,
              ].join(", "),
              boxShadow: [
                { offsetX: 0, offsetY: 10, blurRadius: 20, spreadDistance: -6, color: colors.shadow },
                { offsetX: 0, offsetY: 1, blurRadius: 0, color: colors.sheen, inset: true },
              ],
            }}
          />
        </View>
      )}
    </Pressable>
  );
}
