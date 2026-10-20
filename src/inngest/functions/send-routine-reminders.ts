import { cron, NonRetriableError } from "inngest";

import { FcmError, fcmConfigured, sendFcm } from "@/lib/server/fcm";
import { reminderMessage } from "@/lib/server/reminder-message";
import { recordNotification } from "@/lib/server/notifications";
import { claimReminder, findDueReminders, forgetDevice, markReminderSent } from "@/lib/server/reminders";

import { inngest } from "../client";

/**
 * Every minute: push each routine reminder whose time has come on the device's own clock, in the
 * device's language, through Firebase Cloud Messaging. Each reminder goes out once per device and
 * day; a task already ticked gets none.
 */
export const sendRoutineReminders = inngest.createFunction(
  {
    id: "send-routine-reminders",
    triggers: [cron("* * * * *")],
    // Runs never overlap, so a slow minute can't send a reminder twice.
    concurrency: { limit: 1 },
  },
  async ({ step, logger }) => {
    if (!fcmConfigured) {
      logger.warn("Routine reminders skipped: FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY are not set");
      return { skipped: "not configured" };
    }

    const now = await step.run("clock", () => new Date().toISOString());
    const due = await step.run("find-due-reminders", () => findDueReminders(new Date(now)));

    let sent = 0;
    for (const reminder of due) {
      const outcome = await step.run(`send-${reminder.routineId}-${reminder.deviceId}-${reminder.date}`, async () => {
        if (!(await claimReminder(reminder))) return "already-sent";
        try {
          const result = await sendFcm(reminderMessage(reminder, new Date(now)));
          if (result === "unregistered") {
            await forgetDevice(reminder.deviceId);
            return "device-forgotten";
          }
        } catch (err) {
          // A rejected message or bad credentials won't get better with retries; outages will.
          if (err instanceof FcmError && err.status >= 400 && err.status < 500 && err.status !== 429) {
            throw new NonRetriableError(err.message);
          }
          throw err;
        }
        await markReminderSent(reminder);
        // In the app's notification inbox too: once per task and time, however many devices it reached.
        await recordNotification(reminder.userId, `reminder:${reminder.routineId}:${reminder.date}:${reminder.slot}:${reminder.minutes}`, {
          kind: "routine_reminder",
          routineId: reminder.routineId,
          date: reminder.date,
          slot: reminder.slot,
          productName: reminder.productName,
        });
        return "sent";
      });
      if (outcome === "sent") sent++;
    }
    return { due: due.length, sent };
  },
);
