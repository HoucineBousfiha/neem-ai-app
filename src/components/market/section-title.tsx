import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

/** A section's name with, at its end, the way to see all of it. */
export function SectionTitle({ children, icon, action, onAction }: { children: string; /** Before the name. */ icon?: ReactNode; action?: string; onAction?: () => void }) {
  return (
    <View className="min-h-[28px] flex-row items-center justify-between gap-3">
      <View className="shrink flex-row items-center gap-1.5">
        {icon}
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="shrink text-left font-sans-semibold text-[18px] leading-[24px] text-heading">
          {children}
        </Text>
      </View>
      {action && onAction ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${action}, ${children}`} hitSlop={12} onPress={onAction} className="active:opacity-60">
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[14px] text-mark">
            {action}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
