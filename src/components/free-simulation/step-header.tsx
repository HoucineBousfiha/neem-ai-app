import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, Text, View } from "react-native";

import { ProfileButton } from "@/components/profile/profile-button";
import { useThemeColors } from "@/theme/colors";

export const STEP_PADDING_X = 22;

/**
 * Back chevron, profile avatar, title and subtitle at the top of every free simulation step.
 * Without `onBack` (the first step: nothing to go back to) the chevron's place stays empty so titles line up.
 */
export function StepHeader({ title, subtitle, onBack }: { title: string; subtitle: string; onBack?: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();

  return (
    <View>
      <View
        className="h-11 flex-row items-center justify-between"
        style={{ paddingStart: STEP_PADDING_X - 10, paddingEnd: STEP_PADDING_X }}
      >
        {onBack && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("freeSimulation.back")}
            hitSlop={12}
            onPress={onBack}
            className="h-11 w-11 items-center justify-center"
          >
            <SymbolView
              name={{ ios: "chevron.left", android: "arrow_back" }}
              size={22}
              weight="medium"
              tintColor={colors.heading}
              style={{ transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
            />
          </Pressable>
        )}
        {/* Keeps the avatar at the end when there is no back button. */}
        {!onBack && <View />}
        <ProfileButton />
      </View>

      <View style={{ paddingHorizontal: STEP_PADDING_X }}>
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={1.2}
          className="mt-4 text-left font-sans-semibold text-[31px] leading-[38px] tracking-[-0.6px] text-heading"
        >
          {title}
        </Text>
        <Text
          maxFontSizeMultiplier={1.3}
          className="mt-2 text-left font-sans text-[17px] leading-[24px] tracking-[-0.2px] text-foreground-muted"
        >
          {subtitle}
        </Text>
      </View>
    </View>
  );
}
