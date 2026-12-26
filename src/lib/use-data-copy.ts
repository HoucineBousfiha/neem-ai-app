import { useUser } from "@clerk/expo";
import type { TFunction } from "i18next";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";

import { currentLanguage } from "@/i18n";
import { alerts } from "@/lib/alerts";
import { ApiError, useApi } from "@/lib/api";

let sending = false;

/** Said at once; if the email couldn't go, the same alert becomes an error with Retry. */
async function request(api: ReturnType<typeof useApi>, t: TFunction, email: string) {
  // Taps while one is on its way do nothing more.
  if (sending) return;
  sending = true;
  const id = "data-copy";
  // The address keeps its own direction inside an Arabic sentence.
  alerts.success({ id, title: t("privacyCenter.dataCopySent"), message: t("privacyCenter.dataCopySentBody", { email: `\u2066${email}\u2069` }), duration: 6000 });
  try {
    await api("/api/me/data-copy", { method: "POST", json: { locale: currentLanguage() } });
  } catch (err) {
    const code = err instanceof ApiError ? err.code : null;
    if (code === "too_many") alerts.info({ id, title: t("privacyCenter.dataCopyTooMany"), message: t("privacyCenter.dataCopyTooManyBody") });
    else if (code === "no_email") alerts.error({ id, title: t("privacyCenter.dataCopyFailed"), message: t("privacyCenter.dataCopyNoEmail") });
    else
      alerts.error({
        id,
        title: t("privacyCenter.dataCopyFailed"),
        message: err instanceof ApiError ? undefined : t("alerts.offlineBody"),
        action: { label: t("alerts.retry"), onPress: () => void request(api, t, email) },
      });
  } finally {
    sending = false;
  }
}

/** "Request a copy of my data": the server emails a private link to the account's address. */
export function useDataCopy() {
  const { t } = useTranslation();
  const api = useApi();
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress ?? "";
  return useCallback(() => void request(api, t, email), [api, t, email]);
}
