import { Button, Host, Menu, RNHostView } from "@expo/ui/swift-ui";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { LanguagePill } from "@/components/welcome/language-pill";
import { LANGUAGES } from "@/i18n";

import type { LanguageSelectProps } from "./language-select";

/** Native iOS pull-down on the language capsule at the end of the menu row. */
export function LanguageSelect({ value, onChange, disabled }: LanguageSelectProps) {
  const { t } = useTranslation();
  const current = LANGUAGES.find((l) => l.code === value) ?? LANGUAGES[0];

  return (
    <Host matchContents>
      <Menu
        label={
          <RNHostView matchContents>
            {/* Vertical padding grows the touch target to 44pt around the 30pt pill. */}
            <View
              accessible
              accessibilityRole="button"
              accessibilityLabel={`${t("menu.language")}, ${current.nativeName}`}
              className="py-[7px]"
              style={{ opacity: disabled ? 0.6 : 1 }}
            >
              <LanguagePill label={current.nativeName} lite />
            </View>
          </RNHostView>
        }
      >
        {LANGUAGES.map((language) => (
          <Button
            key={language.code}
            // Each language is written in its own script.
            label={language.nativeName}
            systemImage={language.code === current.code ? "checkmark" : undefined}
            onPress={() => onChange(language.code)}
          />
        ))}
      </Menu>
    </Host>
  );
}
