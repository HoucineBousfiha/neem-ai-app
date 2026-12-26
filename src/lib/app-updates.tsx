import * as Sentry from "@sentry/react-native";
import { reloadAppAsync } from "expo";
import { usePathname } from "expo-router";
import * as Updates from "expo-updates";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";

import { getAlerts } from "@/lib/alerts";
import { canRestart, shouldCheck } from "@/lib/app-update-rules";
import { useSearchFrom } from "@/lib/marketplace/search-mode";
import { palette } from "@/theme/colors";

// App updates sent over the air (EAS Update). A cold launch downloads one in the background and the
// next cold launch uses it, but phones keep an app alive for days. So the app also asks when it comes
// back to the foreground, and moves to a downloaded update when it returns after a long time away, on
// a tab where nothing would be lost. Never in the middle of something, and never with a question.

// Off in development builds, on the web, and in a store build without an update address.
const ENABLED = !__DEV__ && Platform.OS !== "web" && Updates.isEnabled;

// Back in the app, how long a tapped notification, link or widget gets to open its page first.
const SETTLE_MS = 600;

let lastCheck: number | null = null;
let lastTouch = 0;

/** Every touch on the app's pages (the root layout): someone already using the app isn't interrupted. */
export function noteTouch() {
  lastTouch = Date.now();
}

/** Asks for an update and downloads it. Quiet: offline or refused, the next return asks again. */
async function download() {
  if (!ENABLED) return;
  lastCheck = Date.now();
  try {
    const found = await Updates.checkForUpdateAsync();
    if (found.isAvailable || found.isRollBackToEmbedded) await Updates.fetchUpdateAsync();
  } catch (err) {
    console.log("No app update this time:", err);
  }
}

/** Restarts into the downloaded update, behind the launch screen's own color (no spinner). */
function useRestart() {
  const { colorScheme } = useColorScheme();
  const backgroundColor = palette[colorScheme === "dark" ? "dark" : "light"].splash;
  return useCallback(
    () => Updates.reloadAsync({ reloadScreenOptions: { backgroundColor, fade: true, spinner: { enabled: false } } }),
    [backgroundColor],
  );
}

/** Mounted once in the root layout, inside the open app. Draws nothing. */
export function AppUpdates() {
  return ENABLED ? <UpdateWatcher /> : null;
}

function UpdateWatcher() {
  const { isUpdatePending } = Updates.useUpdates();
  const pathname = usePathname();
  const searching = useSearchFrom() !== null;
  const restart = useRestart();
  // As of now, for the listener below.
  const now = useRef({ pending: isUpdatePending, pathname, searching, restart });
  useEffect(() => {
    now.current = { pending: isUpdatePending, pathname, searching, restart };
  });

  useEffect(() => {
    // Expo went back to the store version by itself: the last update couldn't start.
    if (Updates.isEmergencyLaunch) {
      Sentry.captureMessage("App update could not start", { level: "error", extra: { reason: Updates.emergencyLaunchReason } });
    }
  }, []);

  useEffect(() => {
    let leftAt: number | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "background") {
        leftAt = Date.now();
        clearTimeout(timer);
        return;
      }
      // "inactive" (Control Center, the app switcher) is not leaving.
      if (state !== "active" || leftAt === null) return;
      const backAt = Date.now();
      const awayMs = backAt - leftAt;
      leftAt = null;
      const calm = () => {
        const { pending, pathname: path, searching: search } = now.current;
        return canRestart({ pending, awayMs, pathname: path, busy: search || getAlerts().length > 0 || lastTouch >= backAt });
      };
      const check = () => {
        if (shouldCheck(Date.now(), lastCheck)) void download();
      };
      if (!calm()) return check();
      timer = setTimeout(() => {
        if (!calm() || AppState.currentState !== "active") return check();
        now.current.restart().catch((err) => {
          Sentry.captureException(err, { tags: { area: "app-update" } });
        });
      }, SETTLE_MS);
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, []);

  return null;
}

/**
 * For the crash screen: looks for an update while it shows (it may hold the fix), and Try again
 * starts it when it's there, or else the same version again.
 */
export function useRestartAfterCrash() {
  const { isUpdatePending } = Updates.useUpdates();
  const restart = useRestart();
  useEffect(() => {
    void download();
  }, []);
  return () => {
    const again = () => reloadAppAsync("Crash screen: try again");
    void (ENABLED && isUpdatePending ? restart().catch(again) : again());
  };
}
