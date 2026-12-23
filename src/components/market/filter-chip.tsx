import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { selectionHaptic } from "@/lib/haptics";
import { useThemeColors } from "@/theme/colors";

/**
 * A filter choice: a glass capsule, solid forest when picked. `multi` chips are checkboxes (several
 * can be picked), the others radios. `removable` shows an × (an active filter on Explore's row).
 */
export function FilterChip({
  label,
  active,
  onPress,
  count,
  multi = false,
  removable = false,
  icon,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  count?: number;
  multi?: boolean;
  removable?: boolean;
  icon?: SymbolViewProps["name"];
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const tint = active ? colors.onBrand : colors.heading;
  return (
    <Pressable
      accessibilityRole={removable ? "button" : multi ? "checkbox" : "radio"}
      accessibilityState={removable ? undefined : multi ? { checked: active } : { selected: active }}
      accessibilityLabel={removable ? t("market.explore.remove", { label }) : count !== undefined ? `${label}, ${count}` : label}
      hitSlop={4}
      onPress={() => {
        selectionHaptic();
        onPress();
      }}
    >
      {({ pressed }) => (
        <View
          className={`h-9 flex-row items-center gap-1.5 rounded-full px-3.5 ${active ? "" : GLASS_LITE}`}
          style={[active ? { backgroundColor: colors.brand } : undefined, { opacity: pressed ? 0.75 : 1 }]}
        >
          {icon && <SymbolView name={icon} size={13} weight="semibold" tintColor={tint} />}
          <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className={`font-sans-medium text-[14px] ${active ? "text-on-brand" : "text-heading"}`}>
            {label}
          </Text>
          {count !== undefined && (
            <Text maxFontSizeMultiplier={1.2} className={`font-sans text-[13px] ${active ? "text-on-brand" : "text-foreground-muted"}`} style={active ? { opacity: 0.8 } : undefined}>
              {count}
            </Text>
          )}
          {removable && <SymbolView name={{ ios: "xmark", android: "close" }} size={11} weight="bold" tintColor={tint} />}
        </View>
      )}
    </Pressable>
  );
}
