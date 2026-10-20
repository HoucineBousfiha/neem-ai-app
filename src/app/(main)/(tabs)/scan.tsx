import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";
import { TabScreen } from "@/components/tabs/tab-screen";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useThemeColors } from "@/theme/colors";

/**
 * Scan tab: never shown from the tab bar. On iOS the floating Scan button opens the camera
 * (`/scan-product`), and Android's tab bar does the same, so this screen only shows when the
 * route is reached another way (a link). Its button opens the same camera.
 */
export default function Scan() {
  const { t } = useTranslation();
  const colors = useThemeColors();

  return (
    <TabScreen title={t("scanTab.title")}>
      <GlassSurface radius={26} className="mt-8 items-center px-6 py-8">
        <SymbolView name={{ ios: "barcode.viewfinder", android: "barcode_scanner" }} size={30} tintColor={colors.mark} />
        <Text maxFontSizeMultiplier={1.3} className="mt-3 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
          {t("scanTab.body")}
        </Text>
      </GlassSurface>
      <View className="mt-5">
        <PrimaryButton
          label={t("scanTab.cta")}
          icon={{ ios: "barcode.viewfinder", android: "barcode_scanner" }}
          onPress={() => router.push("/scan-product")}
        />
      </View>
    </TabScreen>
  );
}
