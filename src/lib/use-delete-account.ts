import { useClerk, useUser } from "@clerk/expo";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "react-native";

import { useApi } from "@/lib/api";
import { clearCheckpoint } from "@/lib/free-flow-checkpoint";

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
  const [deleting, setDeleting] = useState(false);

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

  const confirm = () =>
    Alert.alert(t("profile.deleteConfirmTitle"), t("profile.deleteConfirmMessage"), [
      { text: t("profile.cancel"), style: "cancel" },
      { text: t("profile.deleteConfirm"), style: "destructive", onPress: () => void deleteAccount() },
    ]);

  return { confirm, deleting };
}
