import * as Device from "expo-device";
import { getCalendars } from "expo-localization";
import * as Notifications from "expo-notifications";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppState, Linking, Platform } from "react-native";

import { currentLanguage } from "@/i18n";
import { type useApi } from "@/lib/api";

import { firebaseMessaging } from "./firebase";
import { configureReminderNotifications, handleReminderAction, presentReminder } from "./reminders";
import { configureSimulationReadyChannel, presentSimulationReady } from "./simulation-ready";

type Api = ReturnType<typeof useApi>;

if (Platform.OS !== "web") {
  // Reminders that arrive while Neem is open still show as a banner.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

// The iOS Simulator has no APNs: registering for remote messages there only times out, so this
// device gets no token and no reminders (local notifications still work).
const remotePushUnavailable = Platform.OS === "ios" && !Device.isDevice;

/** The device's IANA time zone, e.g. "Africa/Casablanca": reminders go out on local time. */
function deviceTimeZone() {
  return getCalendars()[0]?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC";
}

/**
 * This device's FCM token. iOS gives one only once the app is registered for remote messages
 * (APNs); register first when that hasn't happened yet, instead of failing with
 * "messaging/unregistered".
 */
async function deviceToken() {
  const { getMessaging, getToken, isDeviceRegisteredForRemoteMessages, registerDeviceForRemoteMessages } = firebaseMessaging!;
  const messaging = getMessaging();
  if (Platform.OS === "ios" && !isDeviceRegisteredForRemoteMessages(messaging)) {
    await registerDeviceForRemoteMessages(messaging);
  }
  return getToken(messaging);
}

/**
 * Sends this device's FCM token to the server, with the app language and time zone, if the user
 * allowed notifications. Never prompts. Safe to repeat: the server keeps one row per token.
 */
async function registerDevice(api: Api) {
  if (!firebaseMessaging || remotePushUnavailable) return;
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") return;
  const token = await deviceToken();
  await api("/api/push-devices", {
    method: "POST",
    json: { token, platform: Platform.OS, locale: currentLanguage(), timeZone: deviceTimeZone() },
  });
}

/**
 * Asks for notification permission when the user turns on something that notifies them (a routine
 * reminder, "notify me when it's ready"; the system prompt shows only once), then registers the
 * device. Resolves with whether notifications are allowed.
 */
export async function enableNotifications(api: Api) {
  let { status, canAskAgain } = await Notifications.getPermissionsAsync();
  if (status !== "granted" && canAskAgain) ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== "granted") return false;
  await registerDevice(api).catch((err) => console.warn("Registering for reminders failed:", err));
  return true;
}

/** Signing out: the server stops sending this user's reminders to this device. */
export async function unregisterDevice(api: Api) {
  if (!firebaseMessaging || remotePushUnavailable) return;
  const { getMessaging, isDeviceRegisteredForRemoteMessages } = firebaseMessaging;
  // Never registered (e.g. notifications were never allowed): the server has no token to remove.
  if (Platform.OS === "ios" && !isDeviceRegisteredForRemoteMessages(getMessaging())) return;
  try {
    const token = await deviceToken();
    await api("/api/push-devices", { method: "DELETE", json: { token } });
  } catch (err) {
    console.warn("Unregistering from reminders failed:", err);
  }
}

/**
 * Reminders for the signed-in user: the snooze buttons in the app language, this device's
 * registration (again after a token refresh or a language change), Android reminders that arrive
 * while the app is open, and snooze taps made while it's open.
 */
export function useReminderNotifications(api: Api, enabled: boolean) {
  const { t } = useTranslation();

  // `t` changes with the language: the buttons and the server's copy of the language follow it.
  useEffect(() => {
    if (!enabled || Platform.OS === "web") return;
    void Promise.all([configureReminderNotifications(t), configureSimulationReadyChannel(t)])
      .then(() => registerDevice(api))
      .catch((err) => console.warn("Setting up reminders failed:", err));
  }, [enabled, api, t]);

  useEffect(() => {
    if (!enabled || Platform.OS === "web") return;
    const actions = Notifications.addNotificationResponseReceivedListener((response) => {
      void handleReminderAction(response).catch((err) => console.warn("Snoozing the reminder failed:", err));
    });
    if (!firebaseMessaging) return () => actions.remove();

    const { getMessaging, onMessage, onTokenRefresh } = firebaseMessaging;
    const messaging = getMessaging();
    const unsubscribeToken = onTokenRefresh(messaging, () => {
      void registerDevice(api).catch((err) => console.warn("Registering for reminders failed:", err));
    });
    // iOS shows pushes from the APNs alert; on Android they are data and shown by the app.
    const unsubscribeMessages =
      Platform.OS === "android"
        ? onMessage(messaging, (message) => {
            if (!message.data) return;
            void presentSimulationReady(message.data).then((shown) => {
              if (!shown) return presentReminder(message.data!);
            });
          })
        : () => {};
    return () => {
      actions.remove();
      unsubscribeToken();
      unsubscribeMessages();
    };
  }, [enabled, api]);
}

export type NotificationPermission = "granted" | "denied" | "undetermined" | "unavailable";

/**
 * Whether reminders can reach this device: re-read whenever the app comes back to the foreground,
 * since the user may have changed it in Settings. "unavailable" without Firebase (e.g. Expo Go).
 */
export function useNotificationPermission() {
  const [permission, setPermission] = useState<NotificationPermission>(firebaseMessaging ? "undetermined" : "unavailable");

  useEffect(() => {
    if (!firebaseMessaging) return;
    let mounted = true;
    const read = () =>
      void Notifications.getPermissionsAsync().then(({ status, canAskAgain }) => {
        if (mounted) setPermission(status === "granted" ? "granted" : canAskAgain ? "undetermined" : "denied");
      });
    read();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") read();
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  return { permission, openSettings: () => void Linking.openSettings() };
}
