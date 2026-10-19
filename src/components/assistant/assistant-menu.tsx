import { useTranslation } from "react-i18next";
import { Alert, View } from "react-native";

import { GlassIconButton } from "@/components/glass/glass-icon-button";

import { type AssistantMenuProps, hasMenuItems } from "./assistant-menu-items";

/** Fallback (Android/web) until those platforms get their own design: the "⋯" options in an alert. */
export function AssistantMenu(props: AssistantMenuProps) {
  const { t } = useTranslation();
  const { canSave, canClear, hasSaved, onSave, onOpenSaved, onClear } = props;
  if (!hasMenuItems(props)) return <View className="w-10" />;

  return (
    <GlassIconButton
      icon={{ ios: "ellipsis", android: "more_horiz" }}
      label={t("assistant.menu.label")}
      onPress={() =>
        Alert.alert(t("assistant.title"), undefined, [
          ...(canSave ? [{ text: t("assistant.menu.save"), onPress: onSave }] : []),
          ...(hasSaved ? [{ text: t("assistant.menu.saved"), onPress: onOpenSaved }] : []),
          ...(canClear ? [{ text: t("assistant.menu.clear"), style: "destructive" as const, onPress: onClear }] : []),
          { text: t("assistant.cancel"), style: "cancel" },
        ])
      }
    />
  );
}
