import * as StoreReview from "expo-store-review";

import { readPreferences, writePreferences } from "@/lib/preferences";

// Long enough for the screen it leads to (Home) to settle first: the stores' guidance is not to
// ask during navigation.
const AFTER_MS = 1800;

/**
 * The store's own rating prompt, once per install, at a happy moment: a simulation's routine saved
 * (the user saw a result they liked enough to plan around it). Never from a button; "Rate Neem" in
 * the menu is the way to rate on purpose. The stores may still show nothing (they cap how often);
 * TestFlight never shows it, and then it waits for a later moment.
 */
export function askForReviewSoon() {
  if (readPreferences().reviewAsked) return;
  setTimeout(() => {
    void (async () => {
      try {
        if (readPreferences().reviewAsked || !(await StoreReview.isAvailableAsync())) return;
        writePreferences({ reviewAsked: true });
        await StoreReview.requestReview();
      } catch (err) {
        console.warn("The review prompt failed:", err);
      }
    })();
  }, AFTER_MS);
}
