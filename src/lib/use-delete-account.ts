import { useClerk, useUser } from "@clerk/expo";
import * as AppleAuthentication from "expo-apple-authentication";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Platform } from "react-native";

import { useApi } from "@/lib/api";
import { clearCheckpoint } from "@/lib/free-flow-checkpoint";
import { usePurchases } from "@/lib/purchases";
import { alerts } from "@/lib/alerts";

/**
 * "Delete account", shared by the profile and the privacy center: confirms, asks the server to
 * delete everything, then ends the session. `confirm` shows the system confirmation; `deleting` is
 * true while the request runs (the outcome must be known before anything else can happen).
 */
export function useDeleteAccount() {
  const { t } = useTranslation();
  const { user } = useUser();
  const { signOut } = useClerk();
  const api = useApi();
  const { plusDetails, manage } = usePurchases();
  const [deleting, setDeleting] = useState(false);

  const deleteAccount = async () => {
    setDeleting(true);
    try {
      const apple = await appleAuthorizationCode();
      if (apple === "cancelled") {
        setDeleting(false);
        return;
      }
      await api("/api/me", { method: "DELETE", json: apple ? { appleAuthorizationCode: apple } : {} });
      // Inngest deletes the user everywhere (Clerk, Neon, RevenueCat, ImageKit); on this device,
      // the free simulation's saved place goes too. Then end the session right away.
      if (user) clearCheckpoint(user.id);
      await signOut();
    } catch (err) {
      console.error("Account deletion failed:", err);
      alerts.error(t("profile.deleteFailed"));
      setDeleting(false);
    }
  };

  /**
   * Signed in with Apple (on iOS): Apple asks the app to revoke its Sign in with Apple grant when
   * the account is deleted, which takes a fresh authorization code from the Apple sheet. "cancelled"
   * when the user closes the sheet (nothing is deleted); null when there's nothing to revoke or the
   * sheet can't run, and the deletion goes on without it.
   */
  const appleAuthorizationCode = async (): Promise<string | "cancelled" | null> => {
    if (Platform.OS !== "ios" || !user?.externalAccounts.some((account) => account.provider === "apple")) return null;
    try {
      const credential = await AppleAuthentication.signInAsync();
      return credential.authorizationCode;
    } catch (err) {
      if ((err as { code?: unknown }).code === "ERR_REQUEST_CANCELED") return "cancelled";
      console.warn("Apple authorization for account deletion failed:", err);
      return null;
    }
  };

  // Deleting the account doesn't stop the store from billing: say so while Plus still renews, with
  // a way to the store's subscription settings (the stores ask apps to tell users this).
  const renewing = plusDetails?.willRenew === true;
  const confirm = () =>
    Alert.alert(
      t("profile.deleteConfirmTitle"),
      renewing ? `${t("profile.deleteConfirmMessage")}\n\n${t("profile.deleteSubscriptionNote")}` : t("profile.deleteConfirmMessage"),
      [
        { text: t("profile.cancel"), style: "cancel" },
        ...(renewing ? [{ text: t("profile.manage"), onPress: () => void manage() }] : []),
        { text: t("profile.deleteConfirm"), style: "destructive" as const, onPress: () => void deleteAccount() },
      ],
    );

  return { confirm, deleting };
}
