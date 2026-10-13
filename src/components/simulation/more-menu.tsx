import { useTranslation } from "react-i18next";
import { Alert } from "react-native";

import { GlassIconButton } from "@/components/glass/glass-icon-button";

export type MoreMenuProps = { onScanAnother: () => void; onAbout: () => void };

/** Fallback (Android/web) until those platforms get their own design: the options in an alert. */
export function MoreMenu({ onScanAnother, onAbout }: MoreMenuProps) {
  const { t } = useTranslation();

  return (
    <GlassIconButton
      icon={{ ios: "ellipsis", android: "more_horiz" }}
      label={t("simulation.more")}
      onPress={() =>
        Alert.alert(t("simulation.more"), undefined, [
          { text: t("simulation.scanAnother"), onPress: onScanAnother },
          { text: t("simulation.about"), onPress: onAbout },
          { text: t("simulation.cancel"), style: "cancel" },
        ])
      }
    />
  );
}
