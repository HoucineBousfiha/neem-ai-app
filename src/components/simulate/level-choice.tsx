import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { selectionHaptic } from "@/lib/haptics";
import { FOCUS_LEVELS, type FocusLevel } from "@/lib/simulation-focus";
import { useThemeColors } from "@/theme/colors";

/** "How much of this do you have?": four answers side by side, none chosen until one is tapped. */
export function LevelChoice({ label, value, onChange }: { label: string; value: FocusLevel | undefined; onChange: (level: FocusLevel) => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} className="flex-row gap-1.5">
      {FOCUS_LEVELS.map((level) => {
        const active = level === value;
        return (
          <Pressable
            key={level}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            accessibilityLabel={`${label}, ${t(`seeOnMe.levels.${level}`)}`}
            onPress={() => {
              if (active) return;
              selectionHaptic();
              onChange(level);
            }}
            className={`h-11 flex-1 items-center justify-center rounded-[12px] px-1 ${active ? "" : GLASS_LITE}`}
            style={active ? { backgroundColor: colors.brand } : undefined}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              maxFontSizeMultiplier={1.15}
              className={`text-center text-[14px] ${active ? "font-sans-semibold text-on-brand" : "font-sans-medium text-heading"}`}
            >
              {t(`seeOnMe.levels.${level}`)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
