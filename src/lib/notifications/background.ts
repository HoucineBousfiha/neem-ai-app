// Loaded by the app entry (index.ts) before anything else: Android runs these handlers without any
// screen when a reminder arrives or a snooze button is tapped while the app is closed.
import * as Notifications from "expo-notifications";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";

import { firebaseMessaging } from "./firebase";
import { handleReminderAction, presentReminder } from "./reminders";
import { presentSimulationReady } from "./simulation-ready";

const REMINDER_ACTION_TASK = "routine-reminder-action";

if (Platform.OS === "android" && firebaseMessaging) {
  const { getMessaging, setBackgroundMessageHandler } = firebaseMessaging;

  // A reminder or a "simulation ready" notice arrived (FCM data) while the app is in the background or closed.
  setBackgroundMessageHandler(getMessaging(), async (message) => {
    if (!message.data) return;
    if (!(await presentSimulationReady(message.data))) await presentReminder(message.data);
  });

  // A snooze button was tapped while the app is in the background or closed.
  TaskManager.defineTask<Notifications.NotificationTaskPayload>(REMINDER_ACTION_TASK, async ({ data, error }) => {
    if (error || !data || !("actionIdentifier" in data)) return;
    await handleReminderAction(data);
  });
  Notifications.registerTaskAsync(REMINDER_ACTION_TASK).catch((err) =>
    console.warn("Registering the reminder action task failed:", err),
  );
}
