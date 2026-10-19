import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { ProfileButton } from "@/components/profile/profile-button";
import { useMotion } from "@/theme/motion";

export const STEP_PADDING_X = 22;

/**
 * Back chevron, profile avatar, title and subtitle at the top of every free simulation step.
 * Without `onBack` (the first step: nothing to go back to) the chevron's place stays empty so titles line up.
 * `end` replaces the avatar in the end corner (e.g. a close button on a screen opened as a sheet).
 */
export function StepHeader({ title, subtitle, onBack, end }: { title: string; subtitle: string; onBack?: () => void; end?: ReactNode }) {
  const { t } = useTranslation();
  const motion = useMotion();

  return (
    <View>
      <View
        className="h-11 flex-row items-center justify-between"
        style={{ paddingHorizontal: STEP_PADDING_X - 4 }}
      >
        {onBack && (
          <GlassIconButton
            icon={{ ios: "chevron.left", android: "arrow_back" }}
            label={t("freeSimulation.back")}
            onPress={onBack}
            directional
          />
        )}
        {/* Keeps the avatar at the end when there is no back button. */}
        {!onBack && <View />}
        {end ?? <ProfileButton />}
      </View>

      <View style={{ paddingHorizontal: STEP_PADDING_X }}>
        <Animated.View entering={motion.rise(40, 18)}>
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.2}
            className="mt-4 text-left font-sans-semibold text-[31px] leading-[38px] tracking-[-0.6px] text-heading"
          >
            {title}
          </Text>
        </Animated.View>
        <Animated.View entering={motion.rise(120)}>
          <Text
            maxFontSizeMultiplier={1.3}
            className="mt-2 text-left font-sans text-[17px] leading-[24px] tracking-[-0.2px] text-foreground-muted"
          >
            {subtitle}
          </Text>
        </Animated.View>
      </View>
    </View>
  );
}
