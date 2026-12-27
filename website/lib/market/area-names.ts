import { type Area, isOneCity } from "@neem/shared/marketplace/area";

import type { translators } from "./t";

type City = { id: string; name: string };

/** Words for the buyer's cities, the same as the app's `useCityNames`, on the server and in the page. */
export function areaNames(t: ReturnType<typeof translators>["t"], cities: readonly City[], area: Area) {
  const nameOf = (id: string | null) => cities.find((city) => city.id === id)?.name ?? "";
  const labelOf = ({ city, shown }: Area) => (!shown ? t("city.all") : shown.length === 1 ? nameOf(shown[0]!) : shown.length === 0 ? nameOf(city) : t("city.several", { count: shown.length }));
  const cityName = nameOf(area.city);
  return {
    nameOf,
    /** Where orders go. */
    cityName,
    /** What is shown, on the city buttons: "Casablanca", "3 cities", "All cities". */
    areaLabel: labelOf(area),
    everywhere: area.shown === null,
    /** In a sentence: the city, or "your cities" when several are shown. */
    shownPlace: isOneCity(area) ? cityName : t("city.yours"),
    /** For what can't be ordered to the delivery city: "Delivers to Tangier +2". */
    deliversTo: (ids: readonly string[]) => {
      const first = nameOf(ids[0] ?? null);
      if (!first) return t("product.notHere", { city: cityName });
      return ids.length > 1 ? t("explore.deliversToMore", { cities: first, count: ids.length - 1 }) : t("explore.deliversToCities", { cities: first });
    },
  };
}
