import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { selectionHaptic } from "@/lib/haptics";
import { useThemeColors } from "@/theme/colors";

export const SECTION_TABS_HEIGHT = 44;

/**
 * The sections of one long page, all in view at once: the one being read is underlined, a tap goes
 * to another. For lists that change with a tab, use TextTabs.
 */
export function SectionTabs<Key extends string>({ tabs, value, onSelect }: { tabs: { key: Key; label: string }[]; value: Key; onSelect: (key: Key) => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={t("market.product.sections")} className="flex-row px-2" style={{ height: SECTION_TABS_HEIGHT }}>
      {tabs.map((tab) => {
        const active = tab.key === value;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => {
              selectionHaptic();
              onSelect(tab.key);
            }}
            className="grow items-center justify-center px-1.5 active:opacity-60"
          >
            <Text numberOfLines={1} maxFontSizeMultiplier={1.1} className={`text-left text-[14px] ${active ? "font-sans-semibold text-heading" : "font-sans-medium text-foreground-muted"}`}>
              {tab.label}
            </Text>
            <View className="absolute bottom-0 end-2 start-2 h-[3px] rounded-full" style={{ backgroundColor: active ? colors.brand : "transparent" }} />
          </Pressable>
        );
      })}
    </View>
  );
}
