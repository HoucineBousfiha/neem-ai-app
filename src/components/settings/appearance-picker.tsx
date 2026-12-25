import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { selectionHaptic } from "@/lib/haptics";
import type { AppearanceSetting } from "@/theme/appearance";
import { palette, type ThemeColors, useThemeColors } from "@/theme/colors";

const OPTIONS = [
  { value: "light", label: "settings.appearanceLight" },
  { value: "dark", label: "settings.appearanceDark" },
  { value: "system", label: "settings.appearanceSystem" },
] as const;

/**
 * Appearance choice as three previews of the app: Light, Dark, and System split in half
 * (light at the start, dark at the end), each with a radio under it.
 */
export function AppearancePicker({
  value,
  onChange,
}: {
  value: AppearanceSetting;
  onChange: (next: AppearanceSetting) => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();

  return (
    <View accessibilityRole="radiogroup" className="flex-row gap-3">
      {OPTIONS.map((option) => {
        const selected = value === option.value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={t(option.label)}
            accessibilityState={{ checked: selected }}
            onPress={() => {
              if (selected) return;
              selectionHaptic();
              onChange(option.value);
            }}
            className="flex-1 items-center"
          >
            {({ pressed }) => (
              <>
                {/* Forest ring around the chosen preview, a hairline around the others. */}
                <View
                  className={`w-full rounded-[22px] p-[3px] ${selected ? "border-2 border-mark" : "border-2 border-transparent"}`}
                  style={{ transform: [{ scale: pressed ? 0.97 : 1 }] }}
                >
                  <View className="aspect-[0.74] w-full overflow-hidden rounded-[18px] border border-border">
                    {option.value === "system" ? <SplitPreview /> : <MiniApp c={palette[option.value]} />}
                  </View>
                </View>

                <View className="mt-2.5 flex-row items-center gap-1.5">
                  <SymbolView
                    name={
                      selected
                        ? { ios: "checkmark.circle.fill", android: "check_circle" }
                        : { ios: "circle", android: "radio_button_unchecked" }
                    }
                    size={16}
                    tintColor={selected ? colors.mark : colors.foregroundMuted}
                  />
                  <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.3}
                    className={`text-[14px] ${selected ? "font-sans-semibold text-heading" : "font-sans-medium text-foreground-muted"}`}
                  >
                    {t(option.label)}
                  </Text>
                </View>
              </>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

/** System: the light app on the start half, the dark app on the end half, lined up as one screen. */
function SplitPreview() {
  return (
    <View className="flex-1 flex-row">
      <View className="flex-1 overflow-hidden">
        <View className="absolute inset-y-0 w-[200%]" style={{ start: 0 }}>
          <MiniApp c={palette.light} />
        </View>
      </View>
      <View className="flex-1 overflow-hidden">
        <View className="absolute inset-y-0 w-[200%]" style={{ start: "-100%" }}>
          <MiniApp c={palette.dark} />
        </View>
      </View>
    </View>
  );
}

/** A tiny Home drawn in one palette: the search, two rows of products and the five tabs. */
function MiniApp({ c }: { c: ThemeColors }) {
  return (
    <View className="flex-1 p-[8px]" style={{ backgroundColor: c.canvas }}>
      <View className="h-[14px] flex-row items-center gap-[4px] rounded-full px-[6px]" style={{ backgroundColor: c.glassSolid, borderColor: c.brand, borderWidth: 1 }}>
        <View className="h-[4px] w-[4px] rounded-full" style={{ backgroundColor: c.mark }} />
        <Line color={c.foregroundMuted} width="55%" height={3} opacity={0.6} />
      </View>
      {[0, 1].map((row) => (
        <View key={row} className="mt-[6px] flex-row gap-[6px]">
          <MiniProduct c={c} />
          <MiniProduct c={c} />
        </View>
      ))}
      <View
        className="absolute inset-x-[8px] bottom-[7px] h-[14px] flex-row items-center justify-evenly rounded-full"
        style={{ backgroundColor: c.glassSolid, borderColor: c.cardEdge, borderWidth: 1 }}
      >
        {[0, 1, 2, 3, 4].map((tab) => (
          <View key={tab} className="h-[5px] w-[5px] rounded-full" style={{ backgroundColor: tab === 0 ? c.mark : c.foregroundMuted, opacity: tab === 0 ? 1 : 0.5 }} />
        ))}
      </View>
    </View>
  );
}

/** A product card: its picture, its name, its price and the cart button. */
function MiniProduct({ c }: { c: ThemeColors }) {
  return (
    <View className="flex-1 overflow-hidden rounded-[6px]" style={{ backgroundColor: c.glassSolid, borderColor: c.cardEdge, borderWidth: 1 }}>
      <View className="h-[22px]" style={{ backgroundColor: c.accent, opacity: 0.4 }} />
      <View className="gap-[3px] p-[4px]">
        <Line color={c.foregroundMuted} width="80%" height={3} opacity={0.6} />
        <View className="flex-row items-center justify-between">
          <Line color={c.heading} width="50%" height={4} />
          <View className="h-[7px] w-[7px] rounded-full" style={{ backgroundColor: c.brand }} />
        </View>
      </View>
    </View>
  );
}

function Line({
  color,
  width,
  height,
  opacity = 1,
}: {
  color: string;
  width: `${number}%`;
  height: number;
  opacity?: number;
}) {
  return <View className="rounded-full" style={{ backgroundColor: color, width, height, opacity }} />;
}
