import { type Href, router } from "expo-router";
import { useTranslation } from "react-i18next";

import { alerts } from "@/lib/alerts";
import { useMarketplaceMeta } from "@/lib/marketplace-meta";
import { isMarketLocale, pickLocalized } from "@/shared/marketplace";
import { type Area, isOneCity } from "@/shared/marketplace/area";

import { marketArea, setMarketArea, setMarketCity, useMarketArea } from "./city";

/**
 * Words for cities in the reader's language: one by its id, the buyer's choice ("Casablanca",
 * "3 cities", "All cities"), and where a product that doesn't come to them goes.
 */
export function useCityNames() {
  const { t, i18n } = useTranslation();
  const meta = useMarketplaceMeta();
  const area = useMarketArea();
  const locale = isMarketLocale(i18n.language) ? i18n.language : "en";

  const cityName = (id: string | null) => {
    const names = meta.status === "ready" ? meta.meta.cities.find((city) => city.id === id)?.names : undefined;
    return names ? pickLocalized(names, locale) : "";
  };
  const areaLabel = ({ city, shown }: Area) =>
    !shown ? t("market.city.all") : shown.length === 1 ? cityName(shown[0]) : shown.length === 0 ? cityName(city) : t("market.city.several", { count: shown.length });
  const delivery = cityName(area.city);

  return {
    cityName,
    areaLabel,
    /** The delivery city. */
    delivery,
    /** What is shown, on the city buttons. */
    label: areaLabel(area),
    everywhere: area.shown === null,
    /** In a sentence: the city, or "your cities" when several are shown. */
    shownPlace: isOneCity(area) ? delivery : t("market.city.yours"),
    /** For a card that can't be ordered here: "Delivers to Tangier +2". */
    deliversTo: (ids: readonly string[]) => {
      const cities = cityName(ids[0] ?? null);
      if (!cities) return t("market.product.notHere", { city: delivery });
      return ids.length > 1 ? t("market.explore.deliversToMore", { cities, count: ids.length - 1 }) : t("market.explore.deliversToCities", { cities });
    },
  };
}

/** The cities sheet: which cities to see products from. */
export const openCities = () => router.push("/city" as Href);

/** The same sheet for only where orders go, among some cities when given (those a product is delivered to). */
export const openDeliveryCity = (among?: readonly string[]) =>
  router.push({ pathname: "/city", params: { deliver: "1", ...(among && { among: among.join(".") }) } } as unknown as Href);

/** Sends orders to another city, from a product that isn't delivered to the present one: said, with a way back. */
export function useDeliverTo() {
  const { t } = useTranslation();
  const { cityName } = useCityNames();
  return (id: string) => {
    const before = marketArea();
    if (before.city === id) return;
    setMarketCity(id);
    alerts.success({
      id: "delivery-city",
      title: t("market.city.nowTitle", { city: cityName(id) }),
      message: t("market.city.nowBody"),
      action: { label: t("alerts.undo"), onPress: () => setMarketArea(before) },
    });
  };
}
