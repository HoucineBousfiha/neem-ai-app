"use client";

import { everyCity } from "@neem/shared/marketplace/area";

import { useMarket } from "./context";
import { SECONDARY } from "./parts";

export function ShowEveryCity({ className = SECONDARY }: { className?: string }) {
  const { t, area, setArea } = useMarket();
  return (
    <button type="button" onClick={() => setArea(everyCity(area))} className={className}>
      {t("city.showAll")}
    </button>
  );
}

/** After a count of results: the cities they come from, which a click changes, and the way to all of them. */
export function WhichCities() {
  const { t, areaLabel, everywhere, chooseCities } = useMarket();
  return (
    <>
      {" · "}
      <button type="button" onClick={chooseCities} aria-label={`${t("city.title")}: ${areaLabel}`} className="py-1 font-semibold text-mark underline-offset-4 hover:underline">
        {areaLabel}
      </button>
      {!everywhere && (
        <>
          {" · "}
          <ShowEveryCity className="py-1 underline-offset-4 hover:underline" />
        </>
      )}
    </>
  );
}
