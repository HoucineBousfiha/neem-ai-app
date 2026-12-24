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

/** A light tick when a choice changes: a size, a shop. */
export function selectionHaptic() {
  const h = load();
  if (!h) return;
  const done = Platform.OS === "android" ? h.performAndroidHapticsAsync(h.AndroidHaptics.Segment_Tick) : h.selectionAsync();
  done.catch(() => {
    // No haptics on this device: nothing to do.
  });
}

/** The confirmation felt when something is done, e.g. added to the cart. */
export function successHaptic() {
  const h = load();
  if (!h) return;
  const done =
    Platform.OS === "android"
      ? h.performAndroidHapticsAsync(h.AndroidHaptics.Confirm)
      : h.notificationAsync(h.NotificationFeedbackType.Success);
  done.catch(() => {
    // No haptics on this device: nothing to do.
  });
}

/** The soft tap felt when an added product lands in the cart (after its flight). */
export function landHaptic() {
  const h = load();
  if (!h) return;
  const done =
    Platform.OS === "android" ? h.performAndroidHapticsAsync(h.AndroidHaptics.Clock_Tick) : h.impactAsync(h.ImpactFeedbackStyle.Light);
  done.catch(() => {
    // No haptics on this device: nothing to do.
  });
}

/** What a shown alert feels like (src/lib/alerts.ts): its kind, felt as the system's own. */
export function alertHaptic(kind: "success" | "error" | "warning" | "info") {
  if (kind === "info") return selectionHaptic();
  if (kind === "success") return successHaptic();
  const h = load();
  if (!h) return;
  const done =
    Platform.OS === "android"
      ? h.performAndroidHapticsAsync(kind === "error" ? h.AndroidHaptics.Reject : h.AndroidHaptics.Long_Press)
      : h.notificationAsync(kind === "error" ? h.NotificationFeedbackType.Error : h.NotificationFeedbackType.Warning);
  done.catch(() => {
    // No haptics on this device: nothing to do.
  });
}
