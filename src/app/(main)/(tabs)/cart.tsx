import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { GlassSurface } from "@/components/glass/glass-surface";
import { TabScreen } from "@/components/tabs/tab-screen";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

/**
 * Cart: open to guests (their cart stays on the device and joins the account at sign-in). Lines,
 * grouped by shop, and checkout arrive with the catalog in P1 (PLAN.md 7.6); until then it's empty.
 */
export default function Cart() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const motion = useMotion();

  return (
    <TabScreen title={t("market.cart.title")}>
      <Animated.View entering={motion.rise(100)} className="mt-8">
        <GlassSurface radius={26} className="items-center px-6 py-8">
          <SymbolView name={{ ios: "cart", android: "shopping_cart" }} size={30} tintColor={colors.mark} />
          <Text maxFontSizeMultiplier={1.2} className="mt-3 text-center font-display text-[22px] leading-[28px] text-heading">
            {t("market.cart.emptyTitle")}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
            {t("market.cart.emptyBody")}
          </Text>
          <View className="mt-5">
            <PrimaryButton compact label={t("market.cart.explore")} onPress={() => router.navigate("/explore")} />
          </View>
        </GlassSurface>
      </Animated.View>
    </TabScreen>
  );
}
