import { useTranslation } from "react-i18next";
import { Pressable, Text } from "react-native";

import { TextField } from "@/components/auth/text-field";

export type FormMessage = { text: string; tone: "error" | "info" };

/** Error or confirmation line under a form; read out by screen readers when it changes. */
export function FormMessageText({ message }: { message: FormMessage | null }) {
  if (!message) return null;
  return (
    <Text
      accessibilityLiveRegion="polite"
      className={`font-sans text-body-md ${message.tone === "error" ? "text-error" : "text-foreground-muted"}`}
    >
      {message.text}
    </Text>
  );
}

export function TextLink({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" hitSlop={8} disabled={disabled} onPress={onPress}>
      <Text className="font-sans-medium text-label-lg text-brand dark:text-mark">{label}</Text>
    </Pressable>
  );
}

/** "Don't have an account? Sign up" style line: muted prompt followed by a link. */
export function PromptLink({ prompt, label, onPress }: { prompt: string; label: string; onPress: () => void }) {
  return (
    <Text className="text-center font-sans text-body-md text-foreground-muted">
      {prompt}{" "}
      <Text accessibilityRole="link" onPress={onPress} className="font-sans-medium text-brand dark:text-mark">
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
