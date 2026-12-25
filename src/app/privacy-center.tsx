import { useUser } from "@clerk/expo";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";
import { ListGroup, ListRow } from "@/components/menu/list-group";
import { Subpage } from "@/components/menu/subpage";
import { PulseDots } from "@/components/skeleton/skeleton";
import { openLegalPage } from "@/lib/legal";
import { useNotificationPermission } from "@/lib/notifications/push";
import { requestDataCopy } from "@/lib/support";
import { useDeleteAccount } from "@/lib/use-delete-account";
import { useThemeColors } from "@/theme/colors";

/**
 * Privacy center, from the menu: what Neem keeps about the user (in plain words, matching the
 * Privacy Policy), the choices they have, the legal documents, and account deletion.
 */
export default function PrivacyCenter() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { user } = useUser();
  const notifications = useNotificationPermission();
  const { confirm, deleting } = useDeleteAccount();

  return (
    <Subpage title={t("privacyCenter.title")} subtitle={t("privacyCenter.subtitle")} backLabel={t("privacyCenter.back")}>
      {/* The promises, in one glance. */}
      <GlassSurface radius={16} className="mt-6 gap-3 px-5 py-4">
        {(["noSelfies", "noAds", "private"] as const).map((key) => (
          <View key={key} className="flex-row items-center gap-3">
            <SymbolView name={{ ios: "checkmark.seal.fill", android: "verified" }} size={18} tintColor={colors.mark} />
            <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans-medium text-[14px] leading-[19px] text-heading">
              {t(`privacyCenter.promises.${key}`)}
            </Text>
          </View>
        ))}
      </GlassSurface>

      <ListGroup title={t("privacyCenter.keeps")}>
        <ListRow icon={{ ios: "person.crop.circle", android: "account_circle" }} label={t("privacyCenter.account")} hint={t("privacyCenter.accountHint")} />
        <ListRow icon={{ ios: "bag", android: "shopping_bag" }} label={t("privacyCenter.shopping")} hint={t("privacyCenter.shoppingHint")} />
        <ListRow icon={{ ios: "drop", android: "water_drop" }} label={t("privacyCenter.skin")} hint={t("privacyCenter.skinHint")} />
        <ListRow icon={{ ios: "sparkles", android: "auto_awesome" }} label={t("privacyCenter.results")} hint={t("privacyCenter.resultsHint")} />
      </ListGroup>

      <ListGroup title={t("privacyCenter.choices")}>
        <ListRow
          icon={{ ios: "person.text.rectangle", android: "badge" }}
          label={t("privacyCenter.editProfile")}
          hint={t("privacyCenter.editProfileHint")}
          onPress={() => router.push("/edit-profile")}
        />
        <ListRow
          icon={{ ios: "bell", android: "notifications" }}
          label={t("menu.notifications")}
          hint={notifications.permission === "granted" ? t("menu.notificationsOn") : t("menu.notificationsOff")}
          onPress={notifications.permission === "unavailable" ? undefined : notifications.openSettings}
        />
        <ListRow
          icon={{ ios: "square.and.arrow.down", android: "download" }}
          label={t("privacyCenter.dataCopy")}
          hint={t("privacyCenter.dataCopyHint")}
          onPress={() => void requestDataCopy(user?.id, t("privacyCenter.dataCopySubject"), t("privacyCenter.dataCopyBody"))}
        />
      </ListGroup>

      <ListGroup title={t("privacyCenter.documents")}>
        <ListRow icon={{ ios: "lock.shield", android: "shield" }} label={t("menu.privacyPolicy")} onPress={() => openLegalPage("privacy")} />
        <ListRow icon={{ ios: "doc.text", android: "description" }} label={t("menu.terms")} onPress={() => openLegalPage("terms")} />
      </ListGroup>

      <View className="mt-8">
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy: deleting, disabled: deleting }}
          disabled={deleting}
          onPress={confirm}
          className="h-11 items-center justify-center"
        >
          {deleting ? (
            <PulseDots color={colors.danger} />
          ) : (
            <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[15px] text-error">
              {t("profile.deleteAccount")}
            </Text>
          )}
        </Pressable>
        <Text maxFontSizeMultiplier={1.3} className="mt-1 px-4 text-center font-sans text-[12px] leading-[17px] text-foreground-muted">
          {t("privacyCenter.deleteHint")}
        </Text>
      </View>
    </Subpage>
  );
}
