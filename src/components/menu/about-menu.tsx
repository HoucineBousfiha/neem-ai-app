import Constants from "expo-constants";
import { useTranslation } from "react-i18next";
import { Alert } from "react-native";

import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { openLegalPage } from "@/lib/legal";

const VERSION = Constants.expoConfig?.version;

/** Fallback (Android/web) until those platforms get their own design: the links in an alert. */
export function AboutMenu() {
  const { t } = useTranslation();

  return (
    <GlassIconButton
      icon={{ ios: "info", android: "info" }}
      label={t("menu.about")}
      size={40}
      onPress={() =>
        Alert.alert(`Neem · ${t("menu.version", { version: VERSION })}`, undefined, [
          { text: t("menu.terms"), onPress: () => openLegalPage("terms") },
          { text: t("menu.privacyPolicy"), onPress: () => openLegalPage("privacy") },
          { text: t("menu.helpSupport"), onPress: () => openLegalPage("support") },
          { text: t("menu.cancel"), style: "cancel" },
        ])
      }
    />
  );
}
