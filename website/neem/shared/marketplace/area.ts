// Copied from src/shared/marketplace/area.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Which cities the buyer sees products from, and where their orders go (PLAN.md 7.17). A parcel goes
// to one place, so there is one delivery city: it sets the fees, the cart and the checkout. Browsing
// has no such limit: the products of that city only, of several cities, or of all of them.
//
// Both travel as one word (`?city=`, the website's cookie, the account): the delivery city first, then
// what else is shown: "casablanca", "casablanca.rabat.tangier", "casablanca.all". A city alone is what
// apps from before this sent.

export type Area = {
  /** Where orders go (a cities.id); null when nobody said (every offer then counts the same). */
  city: string | null;
  /** The cities shown, the delivery city always among them; null for all of them. */
  shown: readonly string[] | null;
};

/** Every city, delivering to no one in particular. */
export const EVERYWHERE: Area = { city: null, shown: null };

const CITY = /^[a-z][a-z-]{1,39}$/;
const ALL = "all";
const MAX_SHOWN = 60;

export const isCityId = (value: unknown): value is string => typeof value === "string" && value !== ALL && CITY.test(value);

/** The area in a word from outside; EVERYWHERE when it doesn't read as one. */
export function parseArea(value: unknown): Area {
  if (typeof value !== "string") return EVERYWHERE;
  const [city, ...others] = value.split(".", MAX_SHOWN);
  if (!isCityId(city)) return EVERYWHERE;
  if (others.includes(ALL)) return { city, shown: null };
  return { city, shown: [...new Set([city, ...others.filter(isCityId)])] };
}

/** The area as one word: the same for the same choice, whatever the order it was made in. */
export function writeArea({ city, shown }: Area): string {
  if (!city) return ALL;
  if (!shown) return `${city}.${ALL}`;
  return [city, ...shown.filter((id) => id !== city).sort()].join(".");
}

export const onlyCity = (city: string): Area => ({ city, shown: [city] });
export const everyCity = (area: Area): Area => ({ city: area.city, shown: null });
/** What to show someone who is in a city: its products, or every city's while no shop delivers there. */
export const startingArea = (city: string, cities: readonly { id: string; shops?: number }[]): Area =>
  (cities.find((entry) => entry.id === city)?.shops ?? 0) > 0 ? onlyCity(city) : everyCity(onlyCity(city));
/** Whether the products of just the delivery city are shown. */
export const isOneCity = ({ city, shown }: Area) => city !== null && shown?.length === 1 && shown[0] === city;

/**
 * Ticks or unticks a city. From "all cities", ticking one shows just that one. Orders follow what is
 * shown: when the delivery city is unticked, they go to the first one left. Unticking the last city
 * leaves none, which `isComplete` refuses.
 */
export function toggleCity(area: Area, id: string): Area {
  const shown = !area.shown ? [id] : area.shown.includes(id) ? area.shown.filter((other) => other !== id) : [...area.shown, id];
  return { city: area.city && (shown.length === 0 || shown.includes(area.city)) ? area.city : (shown[0] ?? area.city), shown };
}

/** Whether something is shown (the choice can be used). */
export const isComplete = ({ city, shown }: Area) => city !== null && (shown === null || shown.length > 0);

/** Sends orders to a city: it is shown too. One city shown is replaced by it; several, or all, stay. */
export function deliverTo(area: Area, city: string): Area {
  if (!area.shown) return { city, shown: null };
  if (area.shown.length <= 1) return onlyCity(city);
  return { city, shown: area.shown.includes(city) ? area.shown : [...area.shown, city] };
}

/**
 * The area without cities Neem no longer serves (an admin can take one off); the same object when all
 * are still there. With none left, the products of every city, delivered to `fallback`.
 */
export function knownArea(area: Area, known: readonly string[], fallback: string): Area {
  const served = new Set(known);
  if (area.city && served.has(area.city) && (area.shown ?? []).every((id) => served.has(id))) return area;
  const shown = area.shown?.filter((id) => served.has(id)) ?? null;
  const city = area.city && served.has(area.city) ? area.city : (shown?.[0] ?? (served.has(fallback) ? fallback : (known[0] ?? null)));
  if (!shown) return { city, shown: null };
  return shown.length > 0 ? { city, shown } : { city, shown: null };
}

/** Where a shop delivers, the cities the buyer looks at first, for "Delivers to Tangier". */
export const shownFirst = (cities: readonly string[], { shown }: Area) =>
  shown ? [...cities.filter((id) => shown.includes(id)), ...cities.filter((id) => !shown.includes(id))] : [...cities];
