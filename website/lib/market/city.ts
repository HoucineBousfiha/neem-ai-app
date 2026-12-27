import { everyCity, knownArea, onlyCity, parseArea, writeArea } from "@neem/shared/marketplace/area";
import { cookies } from "next/headers";
import { cache } from "react";

import { listCities } from "@/lib/data/marketplace";

import { ASKED_COOKIE, CITY_COOKIE, DEFAULT_CITY } from "./city-cookie";

/**
 * The cities whose products show and the one orders go to (PLAN.md 7.17), as one word: from a cookie,
 * so pages come priced for them. Until the visitor chooses: every city, delivering to Casablanca.
 */
export const currentArea = cache(async (): Promise<string> => {
  const [chosen, cities] = await Promise.all([chosenArea(), listCities("en")]);
  const area = chosen ?? everyCity(onlyCity(DEFAULT_CITY));
  return writeArea(cities.length > 0 ? knownArea(area, cities.map((city) => city.id), DEFAULT_CITY) : area);
});

const chosenArea = cache(async () => {
  const area = parseArea((await cookies()).get(CITY_COOKIE)?.value);
  return area.city ? area : null;
});

/** What the page knows about the question "Where are you?": answered, or closed. */
export async function cityQuestion() {
  const asked = (await cookies()).get(ASKED_COOKIE)?.value;
  return { picked: (await chosenArea()) !== null, closed: asked !== undefined };
}
