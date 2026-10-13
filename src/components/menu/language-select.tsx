import { useTranslation } from "react-i18next";
import { Alert, Pressable } from "react-native";

import { LanguagePill } from "@/components/welcome/language-pill";
import { type Language, LANGUAGES } from "@/i18n";

export type LanguageSelectProps = { value: Language; onChange: (next: Language) => void; disabled?: boolean };

/** Fallback (Android/web) until those platforms get their own design: the languages in an alert. */
export function LanguageSelect({ value, onChange, disabled }: LanguageSelectProps) {
  const { t } = useTranslation();
  const current = LANGUAGES.find((l) => l.code === value) ?? LANGUAGES[0];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t("menu.language")}, ${current.nativeName}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={7}
      onPress={() =>
        Alert.alert(t("menu.language"), undefined, [
          // Each language is written in its own script.
          ...LANGUAGES.map((l) => ({ text: l.nativeName, onPress: () => onChange(l.code) })),
          { text: t("menu.cancel"), style: "cancel" as const },
        ])
      }
    >
      <LanguagePill label={current.nativeName} lite />
    </Pressable>
  );
}
