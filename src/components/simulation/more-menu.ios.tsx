import { Button, Host, Menu, RNHostView } from "@expo/ui/swift-ui";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";
import { useThemeColors } from "@/theme/colors";

import type { MoreMenuProps } from "./more-menu";

/** Native iOS pull-down menu anchored to the round "more" button. */
export function MoreMenu({ onScanAnother, onAbout }: MoreMenuProps) {
  const { t } = useTranslation();
  const colors = useThemeColors();

  return (
    <Host matchContents>
      <Menu
        label={
          <RNHostView matchContents>
            <View
              accessible
              accessibilityRole="button"
              accessibilityLabel={t("simulation.more")}
            >
              <GlassSurface
                radius={20}
                style={{
                  width: 40,
                  height: 40,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <SymbolView
                  name="ellipsis"
                  size={17}
                  weight="semibold"
                  tintColor={colors.heading}
                />
              </GlassSurface>
            </View>
          </RNHostView>
        }
      >
        <Button
          label={t("simulation.scanAnother")}
          systemImage="viewfinder"
          onPress={onScanAnother}
        />
        <Button
          label={t("simulation.about")}
          systemImage="info.circle"
          onPress={onAbout}
        />
      </Menu>
    </Host>
  );
}
