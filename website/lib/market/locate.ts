import { nearestCity } from "@neem/shared/marketplace/nearest-city";

export type Located = { status: "found"; cityId: string } | { status: "denied" | "unmatched" | "failed" };

const TIMEOUT_MS = 12_000;
/** A position from the last quarter of an hour will do: only the city is needed. */
const RECENT_MS = 15 * 60_000;

/** "Use my location": the browser asks, and the nearest Neem city is worked out here. The position never leaves the page. */
export function locateCity(cities: readonly { id: string }[]): Promise<Located> {
  if (!("geolocation" in navigator)) return Promise.resolve({ status: "failed" });
  return new Promise((resolve) =>
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const cityId = nearestCity(coords, cities);
        resolve(cityId ? { status: "found", cityId } : { status: "unmatched" });
      },
      (error) => resolve({ status: error.code === error.PERMISSION_DENIED ? "denied" : "failed" }),
      { enableHighAccuracy: false, timeout: TIMEOUT_MS, maximumAge: RECENT_MS },
    ),
  );
}
