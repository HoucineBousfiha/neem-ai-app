import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import Animated, { FadeInDown, FadeOutDown, useReducedMotion } from "react-native-reanimated";

import { selectionHaptic } from "@/lib/haptics";
import { useThemeColors } from "@/theme/colors";
import { EASE_OUT } from "@/theme/motion";

const HEIGHT = 44;
/** Room the products leave at their end, so the last ones scroll clear of the button. */
export const CLEAR_FILTERS_SPACE = 60;

/**
 * Clear all, floating at the bottom middle of the products while a filter is on: always in the same
 * place, within the thumb's reach. It slides up quickly from the bottom of the screen, then keeps still.
 */
export function ClearFiltersButton({ visible, bottom, onPress }: { visible: boolean; bottom: number; onPress: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const reduce = useReducedMotion();
  const enter = FadeInDown.duration(200)
    .easing(EASE_OUT)
    .withInitialValues({ opacity: 1, transform: [{ translateY: bottom + HEIGHT }] });
  return (
    <View pointerEvents="box-none" className="absolute end-0 start-0 items-center" style={{ bottom }}>
      {visible && (
        <Animated.View entering={reduce ? undefined : enter} exiting={reduce ? undefined : FadeOutDown.duration(140)}>
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => {
              selectionHaptic();
              onPress();
            }}
            className="flex-row items-center gap-2 rounded-full px-5 active:opacity-80"
            style={{ height: HEIGHT, backgroundColor: colors.brand, boxShadow: `0px 6px 18px ${colors.shadow}` }}
          >
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] text-on-brand">
              {t("market.explore.clearAll")}
            </Text>
            <SymbolView name={{ ios: "xmark", android: "close" }} size={12} weight="bold" tintColor={colors.onBrand} />
          </Pressable>
        </Animated.View>
      )}
    </View>
  );
}
