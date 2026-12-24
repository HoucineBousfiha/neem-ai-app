import type { TFunction } from "i18next";
import { Platform } from "react-native";

import { BillingError } from "@/lib/purchases";
import { alerts } from "@/lib/alerts";

const STORE = Platform.OS === "ios" ? "App Store" : "Google Play";

/**
 * The alert for a failed purchase or restore, by cause: offline, purchases turned off on the
 * device, a store subscription held by another Neem account (offers Restore after a purchase), or
 * the store itself.
 */
export function showBillingFailure(t: TFunction, action: "purchase" | "restore", err: unknown, onRestore?: () => void) {
  const failure = err instanceof BillingError ? err.failure : "unknown";

  if (failure === "notAllowed") {
    alerts.warning({ title: t("paywall.notAllowedTitle"), message: t("paywall.notAllowedBody") });
  } else if (failure === "ownedElsewhere") {
    if (action === "purchase" && onRestore) {
      alerts.warning({
        title: t("paywall.ownedElsewhereTitle"),
        message: t("paywall.ownedElsewhereBody", { store: STORE }),
        action: { label: t("paywall.restore"), onPress: onRestore },
      });
    } else {
      alerts.warning({ title: t("paywall.ownedElsewhereTitle"), message: t("paywall.restoreOwnedElsewhereBody", { store: STORE }) });
    }
  } else if (action === "restore") {
    alerts.error({ title: t("paywall.restoreFailedTitle"), message: t(failure === "network" ? "paywall.restoreFailedBody" : "paywall.storeProblemBody", { store: STORE }) });
  } else {
    alerts.error({
      title: t("paywall.purchaseFailedTitle"),
      message: t(failure === "network" ? "paywall.purchaseOfflineBody" : "paywall.purchaseFailedBody"),
    });
  }
}
