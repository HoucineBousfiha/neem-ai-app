import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

const FEATURES = [
  { key: "faces", icon: { ios: "person", android: "person" } },
  { key: "simulation", icon: { ios: "sparkles", android: "auto_awesome" } },
  { key: "science", icon: { ios: "leaf", android: "eco" } },
] as const satisfies readonly { key: string; icon: SymbolViewProps["name"] }[];

/** Three features, icon beside a two-line label, separated by short hairlines. They cascade in after `delay` ms. */
export function FeatureRow({ delay = 0 }: { delay?: number }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const motion = useMotion();

  return (
    <View className="flex-row items-center">
      {FEATURES.map((feature, index) => (
        <Fragment key={feature.key}>
          {/* Divider views rather than border-s: side borders don't follow RTL here. */}
          {index > 0 && <View className="mx-1 h-6 w-px bg-accent/50" />}
          <Animated.View entering={motion.stagger(index, delay, 110)} className="flex-1 flex-row items-center justify-center gap-2">
            <SymbolView name={feature.icon} weight="light" size={22} tintColor={colors.mark} />
            <Text className="text-left font-sans text-[13px] leading-[16px] text-heading/80">
              {t(`welcome.features.${feature.key}`)}
            </Text>
          </Animated.View>
        </Fragment>
      ))}
    </View>
  );
}
