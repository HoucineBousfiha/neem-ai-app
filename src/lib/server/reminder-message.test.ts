/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { REMINDER_CATEGORY } from "../routine-schedule.ts";
import { reminderMessage, reminderText } from "./reminder-message.ts";
import type { DueReminder } from "./reminders.ts";

const reminder: DueReminder = {
  userId: "user_test",
  routineId: "6f1c2b0e-8a4d-4c4e-9a51-3f0d7e2a9b11",
  deviceId: "0d2f7c1e-1111-4c4e-9a51-3f0d7e2a9b11",
  date: "2026-10-14",
  slot: "morning",
  minutes: 480,
  token: "device-token",
  platform: "ios",
  locale: "en",
  productName: "Niacinamide Serum",
};
const now = new Date("2026-10-14T07:00:00Z");

describe("reminder text", () => {
  it("is written in the device's language", () => {
    assert.deepEqual(reminderText("en", "morning", "Niacinamide Serum"), {
      title: "Morning routine",
      body: "Time for your Niacinamide Serum.",
    });
    assert.equal(reminderText("fr", "evening", "Sérum").title, "Routine du soir");
    assert.equal(reminderText("ar", "morning", "Niacinamide Serum").body, "حان وقت Niacinamide Serum.");
  });

  it("falls back to English", () => {
    assert.equal(reminderText("de", "morning", "Serum").title, "Morning routine");
  });
});

describe("FCM message", () => {
  it("iOS: an alert in the reminder category, so iOS shows the snooze buttons", () => {
    const message = reminderMessage(reminder, now);
    const apns = message.apns as { headers: Record<string, string>; payload: { aps: Record<string, unknown>; body: unknown } };
    assert.equal(message.token, "device-token");
    assert.equal(apns.payload.aps.category, REMINDER_CATEGORY);
    assert.deepEqual(apns.payload.aps.alert, { title: "Morning routine", body: "Time for your Niacinamide Serum." });
    assert.equal(apns.headers["apns-push-type"], "alert");
    assert.equal(apns.headers["apns-expiration"], String(now.getTime() / 1000 + 3600));
    // The data the native snooze handler (top level) and expo-notifications ("body") read.
    assert.deepEqual(message.data, { type: "routine-reminder", routineId: reminder.routineId, date: "2026-10-14", slot: "morning" });
    assert.deepEqual(apns.payload.body, message.data);
    assert.equal(message.android, undefined);
  });

  it("Android: data only, high priority, with the text for the app to show", () => {
    const message = reminderMessage({ ...reminder, platform: "android", locale: "fr" }, now);
    assert.equal(message.apns, undefined);
    assert.deepEqual(message.android, { priority: "HIGH", ttl: "3600s" });
    assert.equal(message.data?.title, "Routine du matin");
    assert.equal(message.data?.body, "C’est le moment de votre Niacinamide Serum.");
    assert.equal(message.data?.routineId, reminder.routineId);
  });
});
