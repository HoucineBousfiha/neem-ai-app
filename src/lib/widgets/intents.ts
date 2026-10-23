import { router } from "expo-router";
import { useEffect } from "react";
import { AppState } from "react-native";

import type { WidgetIntent } from "./model";

// A widget tap, held from the moment its link arrives (src/app/+native-intent.tsx, which runs
// before the app's screens and knows nothing of the session) until the app is open: through the
// launch splash, the account loading and, when signed out, sign-in.

let held: { intent: WidgetIntent; at: number } | null = null;
let listener: (() => void) | null = null;

// A tap still waiting after this long (a sign-in abandoned and resumed later) is dropped.
const MAX_WAIT_MS = 10 * 60_000;
// Once the app is active again, how long its screens get to settle before the tap is followed.
const SETTLE_MS = 300;

export function holdWidgetIntent(intent: WidgetIntent) {
  held = { intent, at: Date.now() };
  listener?.();
}

/**
 * Opens what the widget was tapped for, on top of the right tab so Back leads somewhere sensible.
 * Neem Free gets the plans for the assistant and the report (as the tab bar and History's report
 * button do); the camera asks for its permission on the scan screen.
 */
function open(intent: WidgetIntent, plus: boolean) {
  switch (intent.kind) {
    case "home":
    // A signed-out widget's Sign in, tapped while signed in (before the widgets caught up).
    case "signin":
      return router.navigate("/home");
    case "routine":
      router.navigate("/home");
      return router.push({ pathname: "/routine-setup", params: { routineId: intent.routineId } });
    case "assistant":
      // Neem Free: the tab is disabled in the native tab bar (it opens the plans instead), so the
      // plans open over Home, as the tab does.
      if (plus) return router.navigate("/assistant");
      router.navigate("/home");
      return router.push("/paywall");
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
    let timer: ReturnType<typeof setTimeout> | undefined;
    let waiting: { remove: () => void } | null = null;

    const go = () => {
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
    // A widget tap brings the app back from the background, and its link arrives before the app is
    // active again: a tab switched then doesn't take (the native tab bar keeps the old tab while
    // the router believes it moved). So wait until the app is active, then a moment for its screens.
    const follow = () => {
      if (!held) return;
      clearTimeout(timer);
      waiting?.remove();
      waiting = null;
      if (AppState.currentState === "active") {
        timer = setTimeout(go, SETTLE_MS);
        return;
      }
      waiting = AppState.addEventListener("change", (state) => {
        if (state !== "active") return;
        waiting?.remove();
        waiting = null;
        timer = setTimeout(go, SETTLE_MS);
      });
    };
    follow();
    listener = follow;
    return () => {
      if (listener === follow) listener = null;
      clearTimeout(timer);
      waiting?.remove();
    };
  }, [enabled, freeSimulation, plus]);
}
