import { useClerk, useUser } from "@clerk/expo";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, Text, View } from "react-native";

import { NeemMark } from "@/components/brand/neem-mark";
import { GlassSurface } from "@/components/glass/glass-surface";
import { ListGroup, ListRow } from "@/components/menu/list-group";
import { LogOutButton } from "@/components/menu/log-out-button";
import { Subpage } from "@/components/menu/subpage";
import { UserAvatar } from "@/components/profile/user-avatar";
import { PulseDots } from "@/components/skeleton/skeleton";
import { currentLanguage } from "@/i18n";
import { useApi } from "@/lib/api";
import { clearCheckpoint } from "@/lib/free-flow-checkpoint";
import { usePlus, usePurchases } from "@/lib/purchases";
import { displayFullName } from "@/lib/user-name";
import { useThemeColors } from "@/theme/colors";

/**
 * Profile page, opened from the avatar or the menu: who is signed in, the subscription, log out
 * and account deletion.
 */
export default function Profile() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { user } = useUser();
  const { signOut } = useClerk();
  const api = useApi();
  const [deleting, setDeleting] = useState(false);
  const isPro = usePlus();
  const { plusDetails, restore, manage } = usePurchases();
  const [restoring, setRestoring] = useState(false);

  const name = displayFullName(user);
  const email = user?.primaryEmailAddress?.emailAddress;

  const deleteAccount = async () => {
    setDeleting(true);
    try {
      await api("/api/me", { method: "DELETE" });
      // Inngest deletes the user everywhere (Clerk, Neon, RevenueCat, ImageKit); on this device,
      // the free simulation's saved place goes too. Then end the session right away.
      if (user) clearCheckpoint(user.id);
      await signOut();
    } catch (err) {
      console.error("Account deletion failed:", err);
      Alert.alert(t("profile.deleteFailed"));
      setDeleting(false);
    }
  };

  const restorePurchases = async () => {
    if (restoring) return;
    setRestoring(true);
    try {
      if (await restore()) Alert.alert(t("paywall.restoredTitle"), t("paywall.restoredBody"));
      else Alert.alert(t("paywall.nothingToRestoreTitle"), t("paywall.nothingToRestoreBody"));
    } catch {
      Alert.alert(t("paywall.restoreFailedTitle"), t("paywall.restoreFailedBody"));
    } finally {
      setRestoring(false);
    }
  };

  const manageSubscription = async () => {
    if (!(await manage())) Alert.alert(t("profile.manageUnavailableTitle"), t("profile.manageUnavailableBody"));
  };

  // "Renews on 12 March 2027" / "Ends on …" from the store; Arabic keeps Latin digits.
  const language = currentLanguage();
  const planDate = plusDetails?.expiresAt
    ? new Date(plusDetails.expiresAt).toLocaleDateString(language === "ar" ? "ar-u-nu-latn" : language, {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;
  const planHint = !isPro
    ? t("profile.planHint")
    : planDate
      ? t(plusDetails?.willRenew ? "profile.renewsOn" : "profile.endsOn", { date: planDate })
      : t("profile.planHint");

  const confirmDelete = () =>
    Alert.alert(t("profile.deleteConfirmTitle"), t("profile.deleteConfirmMessage"), [
      { text: t("profile.cancel"), style: "cancel" },
      { text: t("profile.deleteConfirm"), style: "destructive", onPress: deleteAccount },
    ]);

  return (
    <Subpage title={t("profile.title")} backLabel={t("profile.back")}>
      <GlassSurface radius={26} className="mt-7 items-center px-6 py-7">
        <GlassSurface radius={45} elevated={false} style={{ padding: 3 }}>
          <UserAvatar size={84} />
        </GlassSurface>
        {name && (
          <Text numberOfLines={1} className="mt-4 text-center font-display text-[22px] leading-[28px] text-heading">
            {name}
          </Text>
        )}
        {email && (
          <Text numberOfLines={1} className="mt-1 text-center font-sans text-[14px] text-foreground-muted">
            {email}
          </Text>
        )}
      </GlassSurface>

      <ListGroup title={t("profile.subscription")}>
        <ListRow
          icon={{ ios: "creditcard", android: "credit_card" }}
          label={isPro ? t("profile.planPlusName") : t("profile.planName")}
          hint={planHint}
          trailing={
            <View
              className={`rounded-full border px-2.5 py-1 ${isPro ? "border-plus-honey/60 bg-plus-honey/15" : "border-mark/40"}`}
            >
              <Text
                maxFontSizeMultiplier={1.2}
                className={`font-sans-semibold text-[12px] ${isPro ? "text-plus-text" : "text-mark"}`}
              >
                {isPro ? t("profile.planPlus") : t("profile.planFree")}
              </Text>
            </View>
          }
        />
        {isPro ? (
          <ListRow
            icon={{ ios: "gearshape", android: "settings" }}
            label={t("profile.manage")}
            hint={t("profile.manageHint")}
            onPress={() => void manageSubscription()}
          />
        ) : (
          <ListRow
            leading={
              <View className="h-9 w-9 items-center justify-center rounded-[12px] bg-plus-honey/20">
                <NeemMark size={22} plus color={colors.plusText} />
              </View>
            }
            label={t("profile.upgrade")}
            hint={t("profile.upgradeHint")}
            onPress={() => router.push("/paywall")}
          />
        )}
        <ListRow
          icon={{ ios: "arrow.clockwise", android: "restore" }}
          label={t("profile.restore")}
          hint={restoring ? t("profile.restoring") : undefined}
          onPress={() => void restorePurchases()}
        />
      </ListGroup>

      <LogOutButton disabled={deleting} className="mt-10" />

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ busy: deleting, disabled: deleting }}
        disabled={deleting}
        onPress={confirmDelete}
        className="mt-2 h-11 items-center justify-center"
      >
        {deleting ? (
          <PulseDots color={colors.danger} />
        ) : (
          <View>
            <Text maxFontSizeMultiplier={1.3} className="font-sans-medium text-[15px] text-error">
              {t("profile.deleteAccount")}
            </Text>
          </View>
        )}
      </Pressable>
    </Subpage>
  );
}
