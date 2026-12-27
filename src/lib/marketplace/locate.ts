import { requireOptionalNativeModule } from "expo";

import type { MarketCity } from "@/lib/marketplace-meta";
import { matchCity } from "@/shared/marketplace/city-match";
import { nearestCity } from "@/shared/marketplace/nearest-city";

type LocationModule = typeof import("expo-location");

/**
 * expo-location, or null on a build made before it was added (a top-level import would crash Explore
 * there). Looked up without throwing.
 */
function locationModule(): LocationModule | null {
  if (!requireOptionalNativeModule("ExpoLocation")) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("expo-location") as LocationModule;
}

export type Located =
  | { status: "found"; cityId: string }
  /** The buyer said no (`settings`: only the Settings app can change it now). */
  | { status: "denied"; settings: boolean }
  /** Outside Morocco, or a place no Neem city matches. */
  | { status: "outside" }
  | { status: "unmatched" }
  /** This build has no location module yet (needs a rebuild). */
  | { status: "unavailable" }
  | { status: "failed" };

/**
 * "Use my location": asks once, reads an approximate position (city level is all Neem
 * needs; a recent one is reused), and names the Neem city it is in. Nothing leaves the phone: the
 * place is named by the phone's own geocoder and only the city id is kept.
 */
export async function locateCity(cities: readonly MarketCity[]): Promise<Located> {
  const Location = locationModule();
  if (!Location) return { status: "unavailable" };
  try {
    const current = await Location.getForegroundPermissionsAsync();
    const permission = current.granted || !current.canAskAgain ? current : await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) return { status: "denied", settings: !permission.canAskAgain };

    const position =
      (await Location.getLastKnownPositionAsync({ maxAge: 15 * 60_000, requiredAccuracy: 5_000 })) ??
      (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }));
    const [place] = await Location.reverseGeocodeAsync({ latitude: position.coords.latitude, longitude: position.coords.longitude });
    const named = place ? matchCity(place, cities) : null;
    if (named === "outside") return { status: "outside" };
    // The phone has no name for the place, or one that is no Neem city: the nearest one.
    const match = named ?? nearestCity(position.coords, cities);
    return match ? { status: "found", cityId: match } : { status: "unmatched" };
  } catch (err) {
    console.warn("Locating failed:", err);
    return { status: "failed" };
  }
}
