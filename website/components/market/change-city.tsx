"use client";

import { useMarket } from "./context";
import { TEXT_LINK } from "./parts";

export function ChangeCity() {
  const { t, chooseCity } = useMarket();
  return (
    <button type="button" onClick={chooseCity} className={`py-1 text-[14px] ${TEXT_LINK}`}>
      {t("shopPage.changeCity")}
    </button>
  );
}
