import { Button, Host, Menu, RNHostView, Section } from "@expo/ui/swift-ui";
import Constants from "expo-constants";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";
import { openLegalPage } from "@/lib/legal";
import { useThemeColors } from "@/theme/colors";

const VERSION = Constants.expoConfig?.version;

/** Native iOS pull-down from the round "i" button: the app version, the legal pages and support. */
export function AboutMenu() {
  const { t } = useTranslation();
  const colors = useThemeColors();

  return (
    <Host matchContents>
      <Menu
        label={
          <RNHostView matchContents>
            <View accessible accessibilityRole="button" accessibilityLabel={t("menu.about")}>
              <GlassSurface radius={20} style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}>
                <SymbolView name="info" size={16} weight="semibold" tintColor={colors.heading} />
              </GlassSurface>
            </View>
          </RNHostView>
        }
      >
        <Section title={`Neem · ${t("menu.version", { version: VERSION })}`}>
          <Button label={t("menu.terms")} systemImage="doc.text" onPress={() => openLegalPage("terms")} />
          <Button label={t("menu.privacyPolicy")} systemImage="lock.shield" onPress={() => openLegalPage("privacy")} />
        </Section>
        <Section>
          <Button
            label={t("menu.helpSupport")}
            systemImage="questionmark.circle"
            onPress={() => openLegalPage("support")}
          />
        </Section>
      </Menu>
    </Host>
  );
}
