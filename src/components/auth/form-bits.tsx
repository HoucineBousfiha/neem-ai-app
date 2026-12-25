import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { TextField } from "@/components/auth/text-field";
import { useThemeColors } from "@/theme/colors";

export type FormMessage = { text: string; tone: "error" | "info" };

/** Error or confirmation line under a form; read out by screen readers when it changes. */
export function FormMessageText({ message }: { message: FormMessage | null }) {
  if (!message) return null;
  return (
    <Text
      accessibilityLiveRegion="polite"
      className={`text-left font-sans text-body-md ${message.tone === "error" ? "text-error" : "text-foreground-muted"}`}
    >
      {message.text}
    </Text>
  );
}

export function TextLink({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" hitSlop={8} disabled={disabled} onPress={onPress}>
      <Text className="text-left font-sans-medium text-label-lg text-mark">{label}</Text>
    </Pressable>
  );
}

/** A checkbox with its label, e.g. "Remember me" under the sign-in form. */
export function CheckboxRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
      className="flex-row items-center gap-2.5 self-start py-1"
      hitSlop={6}
    >
      <View
        className={`h-[22px] w-[22px] items-center justify-center rounded-[7px] border-[1.5px] ${
          checked ? "border-brand bg-brand dark:border-mark dark:bg-mark" : "border-foreground/30"
        }`}
      >
        {checked && <SymbolView name={{ ios: "checkmark", android: "check" }} size={12} weight="bold" tintColor={colors.onBrand} />}
      </View>
      <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[14px] text-foreground">
        {label}
      </Text>
    </Pressable>
  );
}

/** "Don't have an account? Sign up" style line: muted prompt followed by a link. */
export function PromptLink({ prompt, label, onPress }: { prompt: string; label: string; onPress: () => void }) {
  return (
    <Text className="text-center font-sans text-body-md text-foreground-muted">
      {prompt}{" "}
      <Text accessibilityRole="link" onPress={onPress} className="text-left font-sans-medium text-mark">
        {label}
      </Text>
    </Text>
  );
}

/** 6-digit email verification code input. */
export function CodeField({
  value,
  onChangeText,
  onSubmit,
}: {
  value: string;
  onChangeText: (code: string) => void;
  onSubmit: () => void;
}) {
  const { t } = useTranslation();
  return (
    <TextField
      label={t("emailAuth.codeLabel")}
      icon={{ ios: "number", android: "pin" }}
      value={value}
      onChangeText={onChangeText}
      placeholder="000000"
      keyboardType="number-pad"
      textContentType="oneTimeCode"
      autoComplete="one-time-code"
      maxLength={6}
      autoFocus
      returnKeyType="done"
      onSubmitEditing={onSubmit}
    />
  );
}
