// The cities a visitor chose: one word (neem/shared/marketplace/area.ts), the delivery city first. In a
// cookie (nothing else is in it) because pages are priced on the server.
export const CITY_COOKIE = "neem_city";
/** Set once the visitor closed the question about their city: "guest", or "account" after signing in. */
export const ASKED_COOKIE = "neem_city_asked";
/** Where orders go until the buyer says, as in the app: the biggest city. Every city's products show. */
export const DEFAULT_CITY = "casablanca";

const YEAR = 31_536_000;
const keep = (name: string, value: string) => {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${YEAR}; samesite=lax`;
};
export const keepArea = (word: string) => keep(CITY_COOKIE, word);
export const keepAsked = (who: "guest" | "account") => keep(ASKED_COOKIE, who);
export const readCookie = (name: string) => {
  const entry = document.cookie.split("; ").find((part) => part.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : null;
};
