import { router } from "expo-router";
import { useEffect } from "react";

import type { WidgetIntent } from "./model";

// A widget tap, held from the moment its link arrives (src/app/+native-intent.tsx, which runs
// before the app's screens and knows nothing of the session) until the app is open: through the
// launch splash, the account loading and, when signed out, sign-in.

let held: { intent: WidgetIntent; at: number } | null = null;
let listener: (() => void) | null = null;

// A tap still waiting after this long (a sign-in abandoned and resumed later) is dropped.
const MAX_WAIT_MS = 10 * 60_000;

export function holdWidgetIntent(intent: WidgetIntent) {
  held = { intent, at: Date.now() };
  listener?.();
}

/**
 * Opens what the widget was tapped for, on top of the right tab so Back leads somewhere sensible.
 * The screens keep their own rules: the assistant and the report open the paywall on Neem Free
 * (as History's report button does), the camera asks for its permission on the scan screen.
 */
function open(intent: WidgetIntent, plus: boolean) {
  switch (intent.kind) {
    case "home":
      return router.navigate("/home");
    case "routine":
      router.navigate("/home");
      return router.push({ pathname: "/routine-setup", params: { routineId: intent.routineId } });
    case "assistant":
      // The tab sends Neem Free to the paywall itself.
      return router.navigate("/assistant");
    case "scan":
      return router.navigate("/scan-product");
    case "history":
      return router.navigate("/history");
    case "simulation":
      router.navigate("/history");
      return router.push({ pathname: "/simulate/simulation", params: { simulationId: intent.simulationId, from: "history" } });
    case "report":
      router.navigate("/history");
      return router.push(plus ? "/skincare-report" : "/paywall");
  }
}

/**
 * Follows widget taps once the app's main screens are open (`enabled`). During the free simulation
 * there is no schedule or history yet: the tap just opens the app where the user left off.
 */
export function useWidgetLinks(enabled: boolean, freeSimulation: boolean, plus: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const follow = () => {
      const tap = held;
      held = null;
      if (!tap || Date.now() - tap.at > MAX_WAIT_MS || freeSimulation) return;
      try {
        open(tap.intent, plus);
      } catch (err) {
        // The destination couldn't open: the app stays where it is.
        console.warn("Opening a widget link failed:", err);
      }
    };
    follow();
    listener = follow;
    return () => {
      if (listener === follow) listener = null;
    };
  }, [enabled, freeSimulation, plus]);
}
