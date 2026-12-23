// "Use my location": the place the phone's reverse geocoding names, matched to one of Neem's cities.
// Pure, so it is tested without a phone.

export type MatchableCity = { id: string; names: Partial<Record<string, string>>; region: string | null };
export type GeocodedPlace = { city?: string | null; subregion?: string | null; district?: string | null; region?: string | null; isoCountryCode?: string | null };

/** Lower case, no accents or Arabic diacritics, words split on anything else ("Fès-Meknès" → "fes meknes"). */
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

// Names the geocoders use that Neem's lists don't.
const ALIASES: Record<string, string> = { fez: "fes", tanger: "tangier", "dar el beida": "casablanca", "el aaiun": "laayoune", marrakesh: "marrakech" };

/**
 * The city the place is in: its city, subregion or district by name (in any language), else the main
 * (first listed) city of its region. "outside" when the phone is outside Morocco, null when nothing matches.
 */
export function matchCity(place: GeocodedPlace, cities: readonly MatchableCity[]): string | "outside" | null {
  if (place.isoCountryCode && place.isoCountryCode.toUpperCase() !== "MA") return "outside";
  const keys = cities.map((city) => ({
    id: city.id,
    names: new Set([fold(city.id.replace(/-/g, " ")), ...Object.values(city.names).map((name) => fold(name ?? ""))].filter(Boolean)),
  }));
  for (const value of [place.city, place.subregion, place.district]) {
    if (!value) continue;
    const name = fold(value);
    const wanted = ALIASES[name] ?? name;
    const exact = keys.find((city) => city.names.has(wanted) || city.id === wanted);
    if (exact) return exact.id;
    // "Casablanca Anfa", "Prefecture de Rabat": a listed name inside the place's name.
    const inside = keys.find((city) => [...city.names].some((cityName) => cityName.length >= 4 && ` ${name} `.includes(` ${cityName} `)));
    if (inside) return inside.id;
  }
  if (place.region) {
    const region = fold(place.region);
    const first = cities.find((city) => city.region && (fold(city.region) === region || region.includes(fold(city.region)) || fold(city.region).includes(region)));
    if (first) return first.id;
  }
  return null;
}
