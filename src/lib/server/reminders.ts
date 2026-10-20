// Server-only: import from API routes and Inngest functions, never from app screens.
import { and, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";

import { db } from "@/db";
import { products, pushDevices, reminderDeliveries, routineCompletions, routines, users } from "@/db/schema";
import { completionKey, type DateKey, dueReminders, localClock, reminderOf, routinePlan, type Slot } from "@/lib/routine-schedule";

export type DeviceRegistration = {
  userId: string;
  token: string;
  platform: "ios" | "android";
  locale: string;
  timeZone: string;
};

/** Saves the device's token for the signed-in user (it moves over if someone else had it). */
export async function registerDevice({ userId, token, platform, locale, timeZone }: DeviceRegistration) {
  await db
    .insert(pushDevices)
    .values({ userId, token, platform, locale, timeZone })
    .onConflictDoUpdate({
      target: pushDevices.token,
      set: { userId, platform, locale, timeZone, updatedAt: sql`now()` },
    });
}

/** Forgets the device for this user (sign-out); someone else's registration of the token stays. */
export async function unregisterDevice(userId: string, token: string) {
  await db.delete(pushDevices).where(and(eq(pushDevices.userId, userId), eq(pushDevices.token, token)));
}

/** FCM no longer knows the token (app deleted, token replaced): stop sending to it. */
export async function forgetDevice(deviceId: string) {
  await db.delete(pushDevices).where(eq(pushDevices.id, deviceId));
}

/** Every device of the user, for account deletion. */
export async function deleteUserDevices(userId: string) {
  await db.delete(pushDevices).where(eq(pushDevices.userId, userId));
}

export type DueReminder = {
  userId: string;
  routineId: string;
  deviceId: string;
  date: DateKey;
  slot: Slot;
  /** The reminder time, in minutes after local midnight. */
  minutes: number;
  token: string;
  platform: "ios" | "android";
  locale: string;
  productName: string;
};

/**
 * Reminders whose time has come on each device's own clock, for tasks that are due and not done
 * yet that day. Sent ones are left out; the claim in sendReminder makes sure of it.
 */
export async function findDueReminders(now: Date): Promise<DueReminder[]> {
  const rows = await db
    .select({
      routine: {
        id: routines.id,
        userId: routines.userId,
        morning: routines.morning,
        evening: routines.evening,
        frequency: routines.frequency,
        weekdays: routines.weekdays,
        morningReminder: routines.morningReminder,
        eveningReminder: routines.eveningReminder,
        status: routines.status,
        startsOn: routines.startsOn,
        pausedOn: routines.pausedOn,
        productName: routines.productName,
        productCategory: routines.productCategory,
        usagePlan: routines.usagePlan,
        productDirections: products.usageDirections,
      },
      device: {
        id: pushDevices.id,
        token: pushDevices.token,
        platform: pushDevices.platform,
        locale: pushDevices.locale,
        timeZone: pushDevices.timeZone,
      },
    })
    .from(routines)
    .innerJoin(pushDevices, eq(pushDevices.userId, routines.userId))
    .innerJoin(users, and(eq(users.id, routines.userId), isNull(users.deletedAt)))
    .leftJoin(products, eq(products.id, routines.productId))
    .where(
      and(eq(routines.status, "active"), or(isNotNull(routines.morningReminder), isNotNull(routines.eveningReminder))),
    );

  const due = rows.flatMap(({ routine, device }) => {
    const clock = localClock(now, device.timeZone);
    const scheduled = { ...routine, label: routinePlan(routine.usagePlan, routine.productDirections, routine.productCategory) };
    // A routine can have a morning and an evening reminder: each is its own delivery.
    return dueReminders(scheduled, clock).map((slot) => ({
      userId: routine.userId,
      routineId: routine.id,
      deviceId: device.id,
      date: clock.date,
      slot,
      minutes: reminderOf(routine, slot) ?? 0,
      token: device.token,
      platform: device.platform,
      locale: device.locale,
      productName: routine.productName,
    }));
  });
  if (due.length === 0) return [];

  // Skip tasks the user already ticked that day.
  const done = await db
    .select({ routineId: routineCompletions.routineId, date: routineCompletions.date, slot: routineCompletions.slot })
    .from(routineCompletions)
    .where(
      and(
        inArray(routineCompletions.routineId, [...new Set(due.map((r) => r.routineId))]),
        inArray(routineCompletions.date, [...new Set(due.map((r) => r.date))]),
      ),
    );
  const completed = new Set(done.map((c) => completionKey(c.routineId, c.date, c.slot)));
  return due.filter((r) => !completed.has(completionKey(r.routineId, r.date, r.slot)));
}

/**
 * Takes the reminder for this run: true when it hasn't been sent yet. A run that failed after
 * claiming (FCM down) may send it again; one that already sent it never does.
 */
export async function claimReminder({ routineId, deviceId, date, minutes }: DueReminder) {
  await db.insert(reminderDeliveries).values({ routineId, deviceId, date, minutes }).onConflictDoNothing();
  const [row] = await db
    .select({ sentAt: reminderDeliveries.sentAt })
    .from(reminderDeliveries)
    .where(
      and(
        eq(reminderDeliveries.routineId, routineId),
        eq(reminderDeliveries.deviceId, deviceId),
        eq(reminderDeliveries.date, date),
        eq(reminderDeliveries.minutes, minutes),
      ),
    );
  return row !== undefined && row.sentAt === null;
}

export async function markReminderSent({ routineId, deviceId, date, minutes }: DueReminder) {
  await db
    .update(reminderDeliveries)
    .set({ sentAt: sql`now()` })
    .where(
      and(
        eq(reminderDeliveries.routineId, routineId),
        eq(reminderDeliveries.deviceId, deviceId),
        eq(reminderDeliveries.date, date),
        eq(reminderDeliveries.minutes, minutes),
      ),
    );
}
