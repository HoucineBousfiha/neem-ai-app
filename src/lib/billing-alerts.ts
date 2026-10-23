import type { TFunction } from "i18next";
import { Alert, Platform } from "react-native";

import { BillingError } from "@/lib/purchases";

const STORE = Platform.OS === "ios" ? "App Store" : "Google Play";

/**
 * The alert for a failed purchase or restore, by cause: offline, purchases turned off on the
 * device, a store subscription held by another Neem account (offers Restore after a purchase), or
 * the store itself.
 */
export function showBillingFailure(t: TFunction, action: "purchase" | "restore", err: unknown, onRestore?: () => void) {
  const failure = err instanceof BillingError ? err.failure : "unknown";

  if (failure === "notAllowed") {
    Alert.alert(t("paywall.notAllowedTitle"), t("paywall.notAllowedBody"));
  } else if (failure === "ownedElsewhere") {
    if (action === "purchase" && onRestore) {
      Alert.alert(t("paywall.ownedElsewhereTitle"), t("paywall.ownedElsewhereBody", { store: STORE }), [
        { text: t("paywall.notNow"), style: "cancel" },
        { text: t("paywall.restore"), onPress: onRestore },
      ]);
    } else {
      Alert.alert(t("paywall.ownedElsewhereTitle"), t("paywall.restoreOwnedElsewhereBody", { store: STORE }));
    }
  } else if (action === "restore") {
    Alert.alert(t("paywall.restoreFailedTitle"), t(failure === "network" ? "paywall.restoreFailedBody" : "paywall.storeProblemBody", { store: STORE }));
  } else {
    Alert.alert(
      t("paywall.purchaseFailedTitle"),
      t(failure === "network" ? "paywall.purchaseOfflineBody" : "paywall.purchaseFailedBody"),
    );
  }
}
