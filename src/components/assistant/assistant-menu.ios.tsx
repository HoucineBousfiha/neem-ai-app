import { Button, Host, Menu, RNHostView, Section } from "@expo/ui/swift-ui";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";
import { useThemeColors } from "@/theme/colors";

import { type AssistantMenuProps, hasMenuItems } from "./assistant-menu-items";

/**
 * Native iOS pull-down from the assistant's "⋯" button, about the conversation only: save it, see
 * the saved ones (once there are any), clear it.
 */
export function AssistantMenu(props: AssistantMenuProps) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { canSave, canClear, hasSaved, onSave, onOpenSaved, onClear } = props;
  if (!hasMenuItems(props)) return <View className="w-10" />;

  return (
    <Host matchContents>
      <Menu
        label={
          <RNHostView matchContents>
            <View accessible accessibilityRole="button" accessibilityLabel={t("assistant.menu.label")}>
              <GlassSurface radius={20} style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}>
                <SymbolView name="ellipsis" size={17} weight="semibold" tintColor={colors.heading} />
              </GlassSurface>
            </View>
          </RNHostView>
        }
      >
        {(canSave || hasSaved) && (
          <Section>
            {canSave && <Button label={t("assistant.menu.save")} systemImage="bookmark" onPress={onSave} />}
            {hasSaved && <Button label={t("assistant.menu.saved")} systemImage="tray.full" onPress={onOpenSaved} />}
          </Section>
        )}
        {canClear && (
          <Section>
            <Button label={t("assistant.menu.clear")} systemImage="trash" role="destructive" onPress={onClear} />
          </Section>
        )}
      </Menu>
    </Host>
  );
}
