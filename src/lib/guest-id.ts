import * as Crypto from "expo-crypto";

import { readPreferences, writePreferences } from "@/lib/preferences";

// This install's guest id: a random value made once and kept with the app's preferences. The
// guest routes use it to group a visitor's cart and orders (PLAN.md 7.3). It identifies the
// install, never a person, and is not tied to the account (signing in merges the cart instead).

let cached: string | undefined;

export function guestId(): string {
  if (cached) return cached;
  const saved = readPreferences().guestId;
  if (saved && /^[A-Za-z0-9_-]{16,64}$/.test(saved)) return (cached = saved);
  const made = Crypto.randomUUID().replace(/-/g, "");
  cached = made;
  try {
    writePreferences({ guestId: made });
  } catch {
    // Web/Node (the API export) has no preferences file: an id for this run is enough there.
  }
  return made;
}
