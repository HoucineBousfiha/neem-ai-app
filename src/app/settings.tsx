import { type Href, router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";

import { useExploreLabels } from "@/components/market/explore-labels";
import { LanguageSelect } from "@/components/menu/language-select";
import { ListGroup, ListRow } from "@/components/menu/list-group";
import { LogOutButton } from "@/components/menu/log-out-button";
import { Subpage } from "@/components/menu/subpage";
import { SegmentedControl } from "@/components/segmented-control";
import { useAccount } from "@/lib/account";
import { openLegalPage } from "@/lib/legal";
import { useNotificationPermission } from "@/lib/notifications/push";
import { appVersion, rateApp, reviewUrl, shareApp } from "@/lib/support";
import { useAccountLanguage } from "@/lib/use-account-language";
import { useAppearanceSetting } from "@/theme/appearance";

/**
 * Settings, behind Profile's gear: every choice about the app in one place, each row saying what is
 * chosen now. The account, the app's language, look, delivery city and notifications, help, then the
 * legal pages and log out. Open to guests, without the rows that need an account.
 */
export default function Settings() {
  const { t } = useTranslation();
  const { state } = useAccount();
  const member = state.status !== "signed-out";
  const language = useAccountLanguage();
  const [appearance, setAppearance] = useAppearanceSetting();
  const notifications = useNotificationPermission();
  const { cityName } = useExploreLabels();

  return (
    <Subpage title={t("market.settings.title")} backLabel={t("market.product.back")}>
      <ListGroup title={t("market.settings.account")}>
        {member ? (
          <ListRow label={t("market.settings.accountRow")} onPress={() => router.push("/profile")} />
        ) : (
          <ListRow label={t("market.profile.signIn")} onPress={() => router.push("/sign-in")} />
        )}
        {member && <ListRow label={t("menu.privacyCenter")} onPress={() => router.push("/privacy-center")} />}
      </ListGroup>

      <ListGroup title={t("market.settings.preferences")}>
        <ListRow
         
          label={t("menu.language")}
          control={<LanguageSelect value={language.language} disabled={language.busy} onChange={(next) => void language.change(next)} />}
        />
        <ListRow label={t("market.settings.city")} value={cityName} onPress={() => router.push("/city" as Href)} />
        {member && (
          <ListRow
           
            label={t("menu.notifications")}
            value={notifications.permission === "granted" ? t("menu.notificationsOn") : t("menu.notificationsOff")}
            onPress={notifications.permission === "unavailable" ? undefined : notifications.openSettings}
          />
        )}
        <View className="px-4 pb-4 pt-3">
          <Text maxFontSizeMultiplier={1.3} className="mb-2.5 text-left font-sans-medium text-[16px] text-heading">
            {t("menu.appearance")}
          </Text>
          <SegmentedControl
            size="compact"
            value={appearance}
            onChange={setAppearance}
            options={[
              { value: "system", label: t("settings.appearanceSystem") },
              { value: "light", label: t("settings.appearanceLight") },
              { value: "dark", label: t("settings.appearanceDark") },
            ]}
          />
        </View>
      </ListGroup>

      <ListGroup title={t("market.settings.help")}>
        <ListRow label={t("menu.helpSupport")} onPress={() => openLegalPage("support")} />
        <ListRow label={t("market.profile.demo")} onPress={() => router.push("/demo")} />
        {member && <ListRow label={t("menu.reportProblem")} onPress={() => router.push("/report-problem")} />}
        {reviewUrl && <ListRow label={t("menu.rate")} onPress={rateApp} />}
        <ListRow label={t("menu.share")} onPress={() => void shareApp(t("menu.shareMessage"))} />
      </ListGroup>

      <ListGroup title={t("menu.about")}>
        <ListRow label={t("menu.privacyPolicy")} onPress={() => openLegalPage("privacy")} />
        <ListRow label={t("menu.terms")} onPress={() => openLegalPage("terms")} />
      </ListGroup>

      <View className="mt-6">
        {member && <LogOutButton />}
        <Text maxFontSizeMultiplier={1.2} className="mt-4 text-center font-sans text-[12px] text-foreground-muted">
          {`Neem · ${t("menu.version", { version: appVersion })}`}
        </Text>
      </View>
    </Subpage>
  );
}
