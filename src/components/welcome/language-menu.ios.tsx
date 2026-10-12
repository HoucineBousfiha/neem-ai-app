import { Button, Host, Menu, RNHostView } from "@expo/ui/swift-ui";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { LANGUAGES, setLanguage, type Language } from "@/i18n";

import { LanguagePill } from "./language-pill";

/** Native iOS pull-down menu anchored to the language pill. */
export function LanguageMenu() {
  const { i18n } = useTranslation();
  const current = LANGUAGES.find((l) => l.code === i18n.language) ?? LANGUAGES[0];

  return (
    <Host matchContents>
      <Menu
        label={
          <RNHostView matchContents>
            {/* Vertical padding grows the touch target to 44pt around the 30pt pill. */}
            <View className="py-[7px]">
              <LanguagePill label={current.nativeName} />
            </View>
          </RNHostView>
        }
      >
        {LANGUAGES.map((language) => (
          <Button
            key={language.code}
            label={language.nativeName}
            systemImage={language.code === current.code ? "checkmark" : undefined}
            onPress={() => void setLanguage(language.code as Language)}
          />
        ))}
      </Menu>
    </Host>
  );
}
