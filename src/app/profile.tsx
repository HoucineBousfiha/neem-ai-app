import { useUser } from "@clerk/expo";
import { router, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { NeemMark } from "@/components/brand/neem-mark";
import { DemoButton } from "@/components/demo/demo-button";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { ListGroup, ListRow } from "@/components/menu/list-group";
import { LogOutButton } from "@/components/menu/log-out-button";
import { Subpage } from "@/components/menu/subpage";
import { AvatarEditor } from "@/components/profile/avatar-editor";
import { SimulationAllowanceMeter } from "@/components/profile/simulation-allowance-meter";
import { PulseDots } from "@/components/skeleton/skeleton";
import { currentLanguage } from "@/i18n";
import { alerts } from "@/lib/alerts";
import { showBillingFailure } from "@/lib/billing-alerts";
import { usePendingProfile } from "@/lib/profile-edits";
import { usePlus, usePurchases } from "@/lib/purchases";
import { useDeleteAccount } from "@/lib/use-delete-account";
import { useSimulationAllowance } from "@/lib/use-simulation-allowance";
import { displayFullName } from "@/lib/user-name";
import { useThemeColors } from "@/theme/colors";

/**
 * Profile page, opened from the avatar or the menu: who is signed in (photo and name, editable),
 * the subscription, privacy, log out and account deletion.
 */
export default function Profile() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { user } = useUser();
  const { confirm: confirmDelete, deleting } = useDeleteAccount();
  const pending = usePendingProfile();
  const isPro = usePlus();
  // Loaded again each time the profile comes into focus.
  const [focusCount, setFocusCount] = useState(0);
  useFocusEffect(useCallback(() => setFocusCount((n) => n + 1), []));
  const allowance = useSimulationAllowance(isPro, focusCount);
  const { plusDetails, restore, manage } = usePurchases();
  const [restoring, setRestoring] = useState(false);

  // A name being saved shows at once (profile-edits).
  const pendingName = pending.name ? [pending.name.firstName, pending.name.lastName].filter(Boolean).join(" ") : null;
  const name = pendingName || displayFullName(user);
  const email = user?.primaryEmailAddress?.emailAddress;

  const restorePurchases = async () => {
    if (restoring) return;
    setRestoring(true);
    try {
      if (await restore()) alerts.success({ title: t("paywall.restoredTitle"), message: t("paywall.restoredBody") });
      else alerts.info({ title: t("paywall.nothingToRestoreTitle"), message: t("paywall.nothingToRestoreBody") });
    } catch (err) {
      showBillingFailure(t, "restore", err);
    } finally {
      setRestoring(false);
    }
  };

  const manageSubscription = async () => {
    if (!(await manage())) alerts.warning({ title: t("profile.manageUnavailableTitle"), message: t("profile.manageUnavailableBody") });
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
  // A failed renewal comes first: Plus may only last through the store's grace period.
  const planHint = !isPro
    ? t("profile.planHint")
    : plusDetails?.billingIssue
      ? t("profile.billingIssue")
      : planDate
        ? t(plusDetails?.willRenew ? "profile.renewsOn" : "profile.endsOn", { date: planDate })
        : t("profile.planHint");

  return (
    <Subpage
      title={t("profile.title")}
      backLabel={t("profile.back")}
      // Always at hand: the short animated tour of how Neem works.
      trailing={<DemoButton label={t("demo.openShort")} hint={t("demo.openHint")} height={40} />}
    >
      <GlassSurface radius={26} className="mt-7 items-center px-6 py-7">
        <AvatarEditor size={84} />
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
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/edit-profile")}
          className="mt-5"
        >
          {({ pressed }) => (
            <View className={`h-10 flex-row items-center gap-2 rounded-full px-5 ${GLASS_LITE}`} style={{ opacity: pressed ? 0.7 : 1 }}>
              <SymbolView name={{ ios: "pencil", android: "edit" }} size={14} tintColor={colors.mark} />
              <Text maxFontSizeMultiplier={1.3} className="font-sans-medium text-[15px] text-heading">
                {t("profile.editProfile")}
              </Text>
            </View>
          )}
        </Pressable>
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
        {/* Neem Plus: the simulations left for the next 24 hours. */}
        {isPro && allowance !== null && (
          <View className="px-4 py-3.5">
            <SimulationAllowanceMeter allowance={allowance} explain />
          </View>
        )}
        {isPro ? (
          <ListRow
            icon={{ ios: "gearshape", android: "settings" }}
            label={t("profile.manage")}
            hint={plusDetails?.billingIssue ? t("profile.updatePaymentHint") : t("profile.manageHint")}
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

      <ListGroup title={t("profile.privacy")}>
        <ListRow
          icon={{ ios: "hand.raised", android: "privacy_tip" }}
          label={t("menu.privacyCenter")}
          hint={t("menu.privacyCenterHint")}
          onPress={() => router.push("/privacy-center")}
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
