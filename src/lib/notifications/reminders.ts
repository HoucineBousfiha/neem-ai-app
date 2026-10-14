import * as Notifications from "expo-notifications";
import { File, Paths } from "expo-file-system";
import type { TFunction } from "i18next";
import { Platform } from "react-native";

import { type DateKey, REMINDER_CATEGORY, REMINDER_CHANNEL, type Slot, SNOOZE_ACTIONS } from "@/lib/routine-schedule";

/** What a reminder carries besides its text (the FCM data payload, kept on local copies too). */
export type ReminderData = { type: "routine-reminder"; routineId: string; date: DateKey; slot: Slot };

export function isReminderData(data: unknown): data is ReminderData {
  const value = data as Partial<ReminderData> | null;
  return value?.type === "routine-reminder" && typeof value.routineId === "string" && typeof value.date === "string";
}

/**
 * A notification's data. In the app it is an object; in the Android background task (a snooze tap
 * while the app is closed) it arrives as `dataString`, a JSON string, instead.
 */
function contentData(content: Notifications.NotificationContent): unknown {
  const raw = content as Notifications.NotificationContent & { dataString?: string };
  if (raw.data && Object.keys(raw.data).length > 0) return raw.data;
  try {
    return raw.dataString ? JSON.parse(raw.dataString) : null;
  } catch {
    return null;
  }
}

const taskKey = ({ routineId, date, slot }: ReminderData) => `${routineId}:${date}:${slot}`;

/**
 * The reminder category (its snooze buttons, in the app language) and, on Android, its channel.
 * Run at launch and after a language change; the buttons leave the app closed.
 */
export async function configureReminderNotifications(t: TFunction) {
  if (Platform.OS === "android") {
    // Before any token request: Android 13+ only shows the permission prompt once a channel exists.
    await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL, {
      name: t("notifications.channelName"),
      description: t("notifications.channelDescription"),
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  await Notifications.setNotificationCategoryAsync(
    REMINDER_CATEGORY,
    SNOOZE_ACTIONS.map(({ id, minutes }) => ({
      identifier: id,
      buttonTitle: t(minutes === 15 ? "notifications.snooze15" : "notifications.snooze60"),
      options: { opensAppToForeground: false },
    })),
  );
}

/**
 * Android: shows a reminder that arrived as FCM data (FCM's own notifications can't carry buttons).
 * iOS shows reminders itself, from the APNs alert.
 */
export async function presentReminder(data: Record<string, unknown>) {
  const { title, body } = data;
  if (!isReminderData(data) || typeof title !== "string" || typeof body !== "string") return;
  const reminder: ReminderData = { type: data.type, routineId: data.routineId, date: data.date, slot: data.slot };
  await Notifications.scheduleNotificationAsync({
    // The same task's reminder replaces an earlier one.
    identifier: `reminder:${taskKey(reminder)}`,
    content: { title, body, data: reminder, categoryIdentifier: REMINDER_CATEGORY, sound: "default" },
    trigger: { channelId: REMINDER_CHANNEL },
  });
}

// Android can report one button tap twice: to the background task while the app is closed, and to
// the response listener once the app opens. The last taps handled are kept on disk to skip repeats.
const HANDLED_LIMIT = 30;
let handledFile: File | undefined;
const getHandledFile = () => (handledFile ??= new File(Paths.document, "handled-reminder-actions.json"));

function alreadyHandled(key: string) {
  try {
    const file = getHandledFile();
    const handled: string[] = file.exists ? JSON.parse(file.textSync()) : [];
    if (handled.includes(key)) return true;
    if (!file.exists) file.create();
    file.write(JSON.stringify([...handled, key].slice(-HANDLED_LIMIT)));
    return false;
  } catch {
    return false;
  }
}

/**
 * Android: "Snooze 15 min" / "Snooze 1 hour" schedules the same reminder again after that delay.
 * (iOS handles its buttons natively, in modules/neem-reminders.) Returns true when it snoozed.
 */
export async function handleReminderAction(response: Notifications.NotificationResponse) {
  if (Platform.OS !== "android") return false;
  const action = SNOOZE_ACTIONS.find((a) => a.id === response.actionIdentifier);
  const { request, date } = response.notification;
  const data = contentData(request.content);
  if (!action || !isReminderData(data)) return false;
  if (alreadyHandled(`${request.identifier}|${action.id}|${date}`)) return false;

  await Notifications.scheduleNotificationAsync({
    // One snoozed copy per task: snoozing again replaces the earlier one.
    identifier: `snooze:${taskKey(data)}`,
    content: {
      title: request.content.title ?? undefined,
      body: request.content.body ?? undefined,
      data,
      categoryIdentifier: REMINDER_CATEGORY,
      sound: "default",
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: action.minutes * 60,
      channelId: REMINDER_CHANNEL,
    },
  });
  await Notifications.dismissNotificationAsync(request.identifier);
  return true;
}

/** The task was ticked: drop its snoozed reminder and clear its reminder from the notification list. */
export async function clearTaskReminders(reminder: Omit<ReminderData, "type">) {
  const key = taskKey({ type: "routine-reminder", ...reminder });
  try {
    await Notifications.cancelScheduledNotificationAsync(`snooze:${key}`);
    const presented = await Notifications.getPresentedNotificationsAsync();
    await Promise.all(
      presented
        .filter(({ request }) => {
          const data = contentData(request.content);
          return isReminderData(data) && taskKey(data) === key;
        })
        .map(({ request }) => Notifications.dismissNotificationAsync(request.identifier)),
    );
  } catch (err) {
    console.warn("Clearing the task's reminders failed:", err);
  }
}
