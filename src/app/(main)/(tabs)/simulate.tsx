import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { GlassSurface } from "@/components/glass/glass-surface";
import { ListGroup, ListRow } from "@/components/menu/list-group";
import { TabScreen } from "@/components/tabs/tab-screen";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useAccount } from "@/lib/account";
import { useRequireAccount } from "@/lib/require-account";
import { useStartSimulation } from "@/lib/start-simulation";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

/**
 * Simulate: where simulations start (PLAN.md 7.2). Scan any product and see it on your skin, with
 * the free simulation's guided flow while the free credit lasts. Saved results live in History
 * (also under Profile). Simulate on a marketplace product arrives with the catalog in P1.
 */
export default function Simulate() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const motion = useMotion();
  const { state, refresh } = useAccount();
  const requireAccount = useRequireAccount();
  const startSimulation = useStartSimulation();
  const freeCredit = state.status === "ready" && state.account.freeSimulation;

  return (
    <TabScreen title={t("market.simulate.title")} subtitle={t("market.simulate.subtitle")} onRefresh={refresh}>
      <Animated.View entering={motion.rise(100)} className="mt-7">
        <GlassSurface radius={26} className="px-5 pb-5 pt-5">
          <View className="h-12 w-12 items-center justify-center rounded-full bg-accent/25 dark:bg-accent/40">
            <SymbolView name={{ ios: "barcode.viewfinder", android: "barcode_scanner" }} size={24} tintColor={colors.mark} />
          </View>
          <Text maxFontSizeMultiplier={1.2} className="mt-3 text-left font-display text-[24px] leading-[30px] text-heading">
            {t("market.simulate.scanTitle")}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="mt-1 text-left font-sans text-[15px] leading-[21px] text-foreground-muted">
            {t("market.simulate.scanBody")}
          </Text>
          {freeCredit && (
            <Text maxFontSizeMultiplier={1.3} className="mt-3 text-left font-sans-semibold text-[14px] text-mark">
              {t("market.simulate.freeCredit")}
            </Text>
          )}
          <View className="mt-5">
            <PrimaryButton label={t("market.simulate.scanCta")} icon={{ ios: "barcode.viewfinder", android: "barcode_scanner" }} onPress={() => startSimulation()} />
          </View>
        </GlassSurface>
      </Animated.View>

      <Animated.View entering={motion.rise(160)}>
        <ListGroup>
          <ListRow
            icon={{ ios: "clock.arrow.circlepath", android: "history" }}
            label={t("market.simulate.historyTitle")}
            hint={t("market.simulate.historyBody")}
            onPress={() => requireAccount(() => router.push("/history"))}
          />
        </ListGroup>
      </Animated.View>

      <Animated.View entering={motion.rise(220)}>
        <Text maxFontSizeMultiplier={1.3} className="mt-5 px-2 text-center font-sans text-[12px] leading-[17px] text-foreground-muted">
          {t("market.simulate.disclaimer")}
        </Text>
      </Animated.View>
    </TabScreen>
  );
}
