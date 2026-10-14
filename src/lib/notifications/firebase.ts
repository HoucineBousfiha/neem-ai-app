import { isRunningInExpoGo } from "expo";
import { Platform } from "react-native";

type MessagingModule = typeof import("@react-native-firebase/messaging");

/**
 * React Native Firebase messaging, or null where it can't run: Expo Go, the web/Node export of the
 * API routes, and development builds made before Firebase was added. Reminders are then off.
 */
function loadMessaging(): MessagingModule | null {
  if (Platform.OS === "web" || isRunningInExpoGo()) return null;
  try {
    // Loaded on demand: importing it without its native module would crash at startup.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const messaging = require("@react-native-firebase/messaging") as MessagingModule;
    messaging.getMessaging(); // throws when the native module is missing
    return messaging;
  } catch (err) {
    console.warn("Firebase messaging is unavailable; rebuild the app to get reminders:", err);
    return null;
  }
}

export const firebaseMessaging = loadMessaging();
