// Server-only. The FCM message for a routine reminder, in the device's language. Imports use
// relative .ts paths, not "@/" aliases, so Node's test runner can load this file directly.
import ar from "../../i18n/locales/ar.ts";
import en from "../../i18n/locales/en.ts";
import fr from "../../i18n/locales/fr.ts";
import { REMINDER_CATEGORY, REMINDER_CHANNEL, type Slot } from "../routine-schedule.ts";
import type { FcmMessage } from "./fcm.ts";
import type { DueReminder } from "./reminders.ts";

const STRINGS = { en: en.notifications, fr: fr.notifications, ar: ar.notifications };

/** The reminder's text in the device's app language (English when it's unknown). */
export function reminderText(locale: string, slot: Slot, productName: string) {
  const strings = STRINGS[locale as keyof typeof STRINGS] ?? STRINGS.en;
  return {
    title: slot === "morning" ? strings.morningTitle : strings.eveningTitle,
    body: strings.body.replace("{{product}}", productName),
  };
}

// A reminder is no use an hour late: FCM drops it if the phone stays offline that long.
const REMINDER_TTL_SECONDS = 60 * 60;

/**
 * The FCM message for one reminder. iOS: an alert in the reminder category, so iOS shows it with
 * its snooze buttons. Android: data only, so the app presents it itself with the snooze buttons
 * (FCM's own Android notifications can't carry buttons).
 */
export function reminderMessage(reminder: DueReminder, now: Date): FcmMessage {
  const { title, body } = reminderText(reminder.locale, reminder.slot, reminder.productName);
  const data = { type: "routine-reminder", routineId: reminder.routineId, date: reminder.date, slot: reminder.slot };

  if (reminder.platform === "android") {
    return {
      token: reminder.token,
      data: { ...data, title, body },
      android: { priority: "HIGH", ttl: `${REMINDER_TTL_SECONDS}s` },
    };
  }
  return {
    token: reminder.token,
    data,
    apns: {
      headers: {
        "apns-push-type": "alert",
        "apns-priority": "10",
        "apns-expiration": String(Math.floor(now.getTime() / 1000) + REMINDER_TTL_SECONDS),
        // Each task's reminder replaces an earlier one for the same task.
        "apns-collapse-id": `${reminder.routineId}:${reminder.date}:${reminder.slot}`,
      },
      payload: {
        aps: {
          alert: { title, body },
          sound: "default",
          category: REMINDER_CATEGORY,
          "thread-id": REMINDER_CHANNEL,
        },
        // expo-notifications reads a remote notification's data from "body"; the top-level keys
        // (from `data`) are what the native snooze handler reads.
        body: data,
      },
    },
  };
}
