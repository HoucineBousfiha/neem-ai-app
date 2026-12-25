import { type Href, router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";
import { ListGroup, ListRow } from "@/components/menu/list-group";
import { TabScreen } from "@/components/tabs/tab-screen";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useAccount } from "@/lib/account";
import { openExplore } from "@/lib/marketplace/explore";
import { usePlus } from "@/lib/purchases";
import { useRequireAccount } from "@/lib/require-account";
import { useStartSimulation } from "@/lib/start-simulation";

/**
 * Simulate: everything Neem does with your own skin, in one place (PLAN.md 7.2). Scan any product and
 * see it on your skin (the free simulation's guided flow while the free credit lasts), or pick one
 * from the marketplace; then the saved results, the routine and the assistant.
 */
export default function Simulate() {
  const { t } = useTranslation();
  const { state, refresh } = useAccount();
  const plus = usePlus();
  const requireAccount = useRequireAccount();
  const startSimulation = useStartSimulation();
  const freeCredit = state.status === "ready" && state.account.freeSimulation;
  const withAccount = (href: Href) => () => requireAccount(() => router.push(href));

  return (
    <TabScreen title={t("market.simulate.title")} subtitle={t("market.simulate.subtitle")} onRefresh={refresh}>
      <GlassSurface radius={14} className="mt-4 p-4">
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[18px] leading-[24px] text-heading">
          {t("market.simulate.scanTitle")}
        </Text>
        <Text maxFontSizeMultiplier={1.3} className="mt-1 text-left font-sans text-[15px] leading-[21px] text-foreground-muted">
          {t("market.simulate.scanBody")}
        </Text>
        {freeCredit && (
          <Text maxFontSizeMultiplier={1.3} className="mt-2 text-left font-sans-semibold text-[14px] text-mark">
            {t("market.simulate.freeCredit")}
          </Text>
        )}
        <View className="mt-4">
          <PrimaryButton label={t("market.simulate.scanCta")} onPress={() => startSimulation()} />
        </View>
      </GlassSurface>

      <ListGroup>
        <ListRow
          icon={{ ios: "square.grid.2x2", android: "grid_view" }}
          label={t("market.simulate.pickTitle")}
          hint={t("market.simulate.pickBody")}
          onPress={() => openExplore({ simulatable: true })}
        />
        <ListRow icon={{ ios: "clock.arrow.circlepath", android: "history" }} label={t("market.simulate.historyTitle")} hint={t("market.simulate.historyBody")} onPress={withAccount("/history")} />
        <ListRow icon={{ ios: "calendar", android: "calendar_month" }} label={t("market.profile.routine")} hint={t("market.profile.routineHint")} onPress={withAccount("/routine")} />
        <ListRow
          icon={{ ios: "bubble.left.and.text.bubble.right", android: "chat" }}
          label={t("market.home.askTile")}
          hint={t("market.home.askTileBody")}
          onPress={() => requireAccount((account) => router.push(plus || account.isPro ? "/assistant" : "/paywall"))}
        />
      </ListGroup>

      <Text maxFontSizeMultiplier={1.3} className="mt-5 px-2 text-center font-sans text-[12px] leading-[17px] text-foreground-muted">
        {t("market.simulate.disclaimer")}
      </Text>
    </TabScreen>
  );
}
