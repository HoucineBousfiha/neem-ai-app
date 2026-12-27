"use client";

import { useMarket } from "./context";
import { TEXT_LINK } from "./parts";

/** Sends orders to another city, among those a shop delivers to when given. */
export function ChangeCity({ among }: { among?: string[] }) {
  const { t, chooseDelivery } = useMarket();
  return (
    <button type="button" onClick={() => chooseDelivery(among)} className={`py-1 text-[14px] ${TEXT_LINK}`}>
      {t("shopPage.changeCity")}
    </button>
  );
}
