import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, View } from "react-native";

import { selectionHaptic } from "@/lib/haptics";
import { useThemeColors } from "@/theme/colors";

/**
 * A rating as five stars, to the nearest half (`value` 0–5). Filled stars come first in reading
 * order, so in Arabic they fill from the right; the half star is mirrored to match.
 */
export function Stars({ value, size = 13, label }: { value: number; size?: number; label?: string }) {
  const colors = useThemeColors();
  return (
    <View accessible={label !== undefined} accessibilityLabel={label} className="flex-row items-center" style={{ gap: Math.max(1, Math.round(size / 8)) }}>
      {[1, 2, 3, 4, 5].map((star) => {
        const full = value >= star;
        const half = !full && value >= star - 0.5;
        return (
          <SymbolView
            key={star}
            name={full ? { ios: "star.fill", android: "star" } : half ? { ios: "star.leadinghalf.filled", android: "star_half" } : { ios: "star", android: "star_border" }}
            size={size}
            tintColor={full || half ? colors.plusHoney : colors.foregroundSubtle}
            style={half && I18nManager.isRTL ? { transform: [{ scaleX: -1 }] } : undefined}
          />
        );
      })}
    </View>
  );
}

/**
 * Picks a rating from 1 to 5 by tapping a star (44 pt targets). Screen readers get one adjustable
 * control ("3 of 5 stars", swipe up or down to change).
 */
export function StarPicker({ value, onChange, label, size = 30 }: { value: number; onChange: (rating: number) => void; label: string; size?: number }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const pick = (rating: number) => {
    if (rating === value) return;
    selectionHaptic();
    onChange(rating);
  };
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: value > 0 ? t("market.reviews.starsOf", { count: value }) : t("market.reviews.notRated") }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === "increment") pick(Math.min(5, value + 1));
        if (event.nativeEvent.actionName === "decrement") pick(Math.max(1, value - 1));
      }}
      className="flex-row items-center"
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Pressable key={star} onPress={() => pick(star)} hitSlop={2} className="items-center justify-center" style={{ width: Math.max(44, size + 10), height: 44 }}>
          {({ pressed }) => (
            <SymbolView
              name={value >= star ? { ios: "star.fill", android: "star" } : { ios: "star", android: "star_border" }}
              size={size}
              tintColor={value >= star ? colors.plusHoney : colors.foregroundSubtle}
              style={{ transform: [{ scale: pressed ? 0.88 : 1 }] }}
            />
          )}
        </Pressable>
      ))}
    </View>
  );
}
