import { Platform } from "react-native";

type HapticsModule = typeof import("expo-haptics");

// Loaded on first use, and only if this build has the native module: a build from before
// expo-haptics was added simply stays silent instead of crashing.
let haptics: HapticsModule | null | undefined;
function load(): HapticsModule | null {
  if (haptics === undefined) {
    try {
      haptics = require("expo-haptics") as HapticsModule; // eslint-disable-line @typescript-eslint/no-require-imports
    } catch {
      haptics = null;
    }
  }
  return haptics;
}

/** The tap felt when a pull to refresh lets go and the page starts reloading. */
export function refreshHaptic() {
  const h = load();
  if (!h) return;
  const done =
    Platform.OS === "android"
      ? h.performAndroidHapticsAsync(h.AndroidHaptics.Gesture_End)
      : h.impactAsync(h.ImpactFeedbackStyle.Medium);
  done.catch(() => {
    // No haptics on this device (or Low Power Mode): nothing to do.
  });
}
