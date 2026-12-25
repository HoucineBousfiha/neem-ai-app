import { cookies } from "next/headers";

import { listCities } from "@/lib/data/marketplace";

import { CITY_COOKIE, DEFAULT_CITY } from "./city-cookie";

/** The city the visitor buys from (a cookie, so pages come priced for it), or Casablanca. */
export async function currentCity(): Promise<string> {
  const chosen = (await cookies()).get(CITY_COOKIE)?.value;
  if (!chosen) return DEFAULT_CITY;
  return (await listCities("en")).some((city) => city.id === chosen) ? chosen : DEFAULT_CITY;
}
