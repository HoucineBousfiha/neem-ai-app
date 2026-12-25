// The city a visitor picked. In a cookie (nothing else is in it) because pages are priced on the server.
export const CITY_COOKIE = "neem_city";
/** Where buyers start, as in the app: the biggest city. */
export const DEFAULT_CITY = "casablanca";

export function keepCity(cityId: string) {
  document.cookie = `${CITY_COOKIE}=${encodeURIComponent(cityId)}; path=/; max-age=31536000; samesite=lax`;
}
