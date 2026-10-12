import { SymbolView, type SymbolViewProps } from "expo-symbols";
import type { ReactNode } from "react";
import { Text, TextInput, type TextInputProps, View } from "react-native";

import { useThemeColors } from "@/theme/colors";

type Props = TextInputProps & {
  label: string;
  icon: SymbolViewProps["name"];
  /** Optional control at the end of the field, e.g. a show-password toggle. */
  trailing?: ReactNode;
};

/** Labelled input from the email sign-in mockup: leading icon, translucent surface that sits on the glass form card. */
export function TextField({ label, icon, trailing, ...input }: Props) {
  const colors = useThemeColors();

  return (
    <View className="gap-2">
      <Text className="font-sans-medium text-label-lg text-foreground">{label}</Text>
      <View className="h-[50px] flex-row items-center gap-3 rounded-2xl border border-input/80 bg-surface/70 px-4 dark:bg-surface/50">
        <SymbolView name={icon} size={18} tintColor={colors.foregroundMuted} />
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={colors.foregroundMuted}
          className="h-full flex-1 font-sans text-body-lg text-foreground"
          // Keeps the caret and placeholder on the reading side in Arabic.
          style={{ textAlign: "auto" }}
          {...input}
        />
        {trailing}
      </View>
    </View>
  );
}
