import type { TFunction } from "i18next";

import type { Located } from "@/lib/marketplace/locate";

/** Why "Use my location" couldn't tell the city, in words. */
export const locationMessage = (t: TFunction, { status }: Located) =>
  status === "denied"
    ? t("market.explore.locationDenied")
    : status === "outside"
      ? t("market.explore.locationOutside")
      : status === "unmatched"
        ? t("market.explore.locationUnmatched")
        : status === "unavailable"
          ? t("market.explore.locationUnavailable")
          : t("market.explore.locationFailed");
