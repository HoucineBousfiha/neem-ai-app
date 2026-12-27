"use client";

import { useMarket } from "./context";
import { PRIMARY } from "./parts";

/** The main button of a product that isn't delivered to the buyer's city: has it sent to one it goes to. */
export function DeliverThere({ cities }: { cities: string[] }) {
  const { t, nameOf, deliverHere, chooseDelivery } = useMarket();
  const only = cities.length === 1 ? cities[0]! : null;
  return (
    <button type="button" onClick={() => (only ? deliverHere(only) : chooseDelivery(cities))} className={`${PRIMARY} w-full`}>
      {only ? t("product.deliverThere", { city: nameOf(only) }) : t("product.chooseThere")}
    </button>
  );
}
